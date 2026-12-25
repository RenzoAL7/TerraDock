// Package floci runs Terraform against local cloud emulators: Floci (default),
// for AWS, Azure, Google Cloud and Oracle Cloud, or the official AWS Emulator
// (experimental), selected at runtime.
//
// Every run works on a private staging copy of the confirmed (saved) project
// files. The user's folder is never modified: provider endpoints, credentials
// and the state backend are redirected through override files that only exist
// in the staging copy. Real credentials from the environment are removed, and
// projects with a cloud other than AWS run in a container without internet.
package floci

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	DefaultEndpoint = "http://localhost:4566"
	maxLogLines     = 2000
	jobTimeout      = 20 * time.Minute
	stopGrace       = 30 * time.Second
	stateTimeout    = 30 * time.Second
	overrideFile    = "terradock_floci_override.tf"
	providerFile    = "terradock_floci_provider.tf"
)

// Services redirected to Floci. Names are AWS provider `endpoints` arguments.
var services = []string{
	"acm", "apigateway", "apigatewayv2", "autoscaling", "cloudformation", "cloudwatch",
	"dynamodb", "ec2", "ecr", "ecs", "elasticache", "elb", "elbv2", "events", "firehose",
	"iam", "kinesis", "kms", "lambda", "logs", "rds", "route53", "s3", "secretsmanager",
	"ses", "sns", "sqs", "ssm", "stepfunctions", "sts",
}

// Project is the confirmed state of the open project. Dir is empty for
// in-memory examples; for local folders it is used to read *.tfvars files.
type Project struct {
	ID    string
	Name  string
	Dir   string
	Files map[string]string
}

// Source returns the saved files of the open project and its identity.
type Source func() Project

type Config struct {
	Endpoint    string // Floci endpoint; loopback or *.floci.io only.
	AWSEndpoint string // AWS Emulator endpoint; https on loopback only.
	// Floci endpoints for the other clouds; https on loopback only.
	AzureEndpoint, GCPEndpoint, OCIEndpoint string

	Emulator  string // Initial emulator: EmulatorFloci (default) or EmulatorAWS.
	Terraform string // Terraform/OpenTofu binary; looked up in PATH when empty.
	Floci     string // Floci CLI; optional, used only to start Floci for AWS.
	Docker    string // Docker CLI; needed by every emulator but Floci for AWS.
	StateDir  string // Private directory for staging copies and state.
}

// Change is the planned action for one graph resource ID.
type Change struct {
	Address string   `json:"address"`
	Actions []string `json:"actions"`
}

type Plan struct {
	ProjectID   string            `json:"projectId"`
	Fingerprint string            `json:"-"`
	Changes     map[string]string `json:"changes"` // resource ID → create|update|delete|replace|read
	Counts      map[string]int    `json:"counts"`
	CreatedAt   time.Time         `json:"createdAt"`
	Stale       bool              `json:"stale"`
}

type Job struct {
	ID        string    `json:"id"`
	Action    string    `json:"action"`
	Emulator  string    `json:"emulator"`
	ProjectID string    `json:"projectId"`
	State     string    `json:"state"` // running|succeeded|failed|canceled
	Error     string    `json:"error,omitempty"`
	Log       []string  `json:"log"`
	Started   time.Time `json:"started"`
	Finished  time.Time `json:"finished,omitzero"`
}

// Variable is a root input variable. Values are never echoed back.
type Variable struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Required    bool   `json:"required"` // no default in the configuration
	Provided    bool   `json:"provided"` // set by a tfvars file or in TerraDock
	// Suggestion is a value the emulator accepts, such as its compartment.
	Suggestion string `json:"suggestion,omitempty"`
}

type Status struct {
	Emulator         string         `json:"emulator"`
	Emulators        []EmulatorInfo `json:"emulators"`
	Endpoint         string         `json:"endpoint"`
	Clouds           []CloudStatus  `json:"clouds"`            // emulators the project needs
	Isolated         bool           `json:"isolated"`          // Terraform runs in a container
	Blocked          string         `json:"blocked,omitempty"` // why the project cannot run here
	Reachable        bool           `json:"reachable"`
	Terraform        string         `json:"terraform"`
	TerraformVersion string         `json:"terraformVersion"`
	CanStart         bool           `json:"canStart"`
	Job              *Job           `json:"job,omitempty"`
	Plan             *Plan          `json:"plan,omitempty"`
	Deployed         []string       `json:"deployed"`
	Variables        []Variable     `json:"variables"`
}

type Runner struct {
	cfg      Config
	source   Source
	client   *http.Client
	mu       sync.Mutex
	job      *Job
	cancel   context.CancelFunc
	done     chan struct{} // closed when the last started job has finished
	grace    time.Duration // time Terraform gets to stop before being killed
	emulator string
	plans    map[string]*Plan    // emulator+project → last plan
	deployed map[string][]string // emulator+project → resources in its state
	// AWS Emulator process the deployed list was read from; the emulator
	// keeps resources in memory only, so they vanish when it restarts.
	instances map[string]string
	values    map[string]map[string]string // project → variable values (memory only)
	seq       int

	// The Terraform version is read at most once, outside mu, so a slow or
	// failing binary never blocks status, cancel or job logging.
	versionOnce sync.Once
	version     string
}

var hostPattern = regexp.MustCompile(`(?i)^[a-z0-9-]+\.floci\.io$`)

// ValidateEndpoint keeps the integration local: only loopback hosts or the
// Floci wildcard domain (which resolves to 127.0.0.1) are accepted.
func ValidateEndpoint(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || (u.Path != "" && u.Path != "/") || u.RawQuery != "" {
		return "", errors.New("el endpoint de Floci debe ser una URL http(s) sin ruta")
	}
	host := u.Hostname()
	ip := net.ParseIP(host)
	if !strings.EqualFold(host, "localhost") && !(ip != nil && ip.IsLoopback()) && !hostPattern.MatchString(host) {
		return "", errors.New("el endpoint de Floci debe ser local (localhost, 127.0.0.1 o *.floci.io)")
	}
	return u.Scheme + "://" + u.Host, nil
}

// nativeOnly drops .tf.json files from the project. The workspace lists them
// so the editor can warn about them, but Floci keeps staging only native HCL:
// its provider and variable inspection reads HCL syntax.
func nativeOnly(source Source) Source {
	return func() Project {
		project := source()
		files := make(map[string]string, len(project.Files))
		for name, body := range project.Files {
			if !strings.HasSuffix(name, ".tf.json") {
				files[name] = body
			}
		}
		project.Files = files
		return project
	}
}

func New(cfg Config, source Source) (*Runner, error) {
	if cfg.Endpoint == "" {
		cfg.Endpoint = DefaultEndpoint
	}
	endpoint, err := ValidateEndpoint(cfg.Endpoint)
	if err != nil {
		return nil, err
	}
	cfg.Endpoint = endpoint
	if cfg.AWSEndpoint == "" {
		cfg.AWSEndpoint = DefaultAWSEndpoint
	}
	if cfg.AWSEndpoint, err = ValidateAWSEndpoint(cfg.AWSEndpoint); err != nil {
		return nil, err
	}
	for _, cloud := range []struct {
		endpoint  *string
		byDefault string
	}{{&cfg.AzureEndpoint, DefaultAzureEndpoint}, {&cfg.GCPEndpoint, DefaultGCPEndpoint}, {&cfg.OCIEndpoint, DefaultOCIEndpoint}} {
		if *cloud.endpoint == "" {
			*cloud.endpoint = cloud.byDefault
		}
		if *cloud.endpoint, err = ValidateAWSEndpoint(*cloud.endpoint); err != nil {
			return nil, err
		}
	}
	switch cfg.Emulator {
	case "":
		cfg.Emulator = EmulatorFloci
	case EmulatorFloci, EmulatorAWS:
	default:
		return nil, fmt.Errorf("emulador no válido: %q (usa floci o aws)", cfg.Emulator)
	}
	if cfg.Terraform == "" {
		for _, name := range []string{"terraform", "tofu"} {
			if path, err := exec.LookPath(name); err == nil {
				cfg.Terraform = path
				break
			}
		}
	}
	if cfg.Floci == "" {
		if path, err := exec.LookPath("floci"); err == nil {
			cfg.Floci = path
		}
	}
	if cfg.Docker == "" {
		if path, err := exec.LookPath("docker"); err == nil {
			cfg.Docker = path
		}
	}
	if cfg.StateDir == "" {
		base, err := os.UserCacheDir()
		if err != nil {
			base = os.TempDir()
		}
		cfg.StateDir = filepath.Join(base, "terradock", "floci")
	}
	if err := os.MkdirAll(cfg.StateDir, 0o700); err != nil {
		return nil, fmt.Errorf("prepare floci state dir: %w", err)
	}
	return &Runner{cfg: cfg, source: nativeOnly(source), client: &http.Client{Timeout: 1500 * time.Millisecond}, emulator: cfg.Emulator, grace: stopGrace, plans: map[string]*Plan{}, deployed: map[string][]string{}, instances: map[string]string{}, values: map[string]map[string]string{}}, nil
}

func stateKey(emulator, projectID string) string { return emulator + "\x00" + projectID }

func (r *Runner) endpoint(emulator string) string {
	if emulator == EmulatorAWS {
		return r.cfg.AWSEndpoint
	}
	return r.cfg.Endpoint
}

func (r *Runner) canStart(emulator string) bool {
	if emulator == EmulatorAWS {
		return r.cfg.Docker != ""
	}
	return r.cfg.Floci != ""
}

// Emulator returns the selected emulator.
func (r *Runner) Emulator() string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.emulator
}

// SetEmulator selects the emulator for later runs. Plans, state and staging
// copies are kept per emulator, so switching back finds them again.
func (r *Runner) SetEmulator(id string) error {
	if id != EmulatorFloci && id != EmulatorAWS {
		return errors.New("emulador no válido")
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.job != nil && r.job.State == "running" {
		return ErrBusy
	}
	r.emulator = id
	return nil
}

// Close cancels the running job and waits for it: leaving earlier would drop
// what Terraform is still writing to its state.
func (r *Runner) Close() {
	r.mu.Lock()
	cancel, done := r.cancel, r.done
	r.mu.Unlock()
	if cancel == nil {
		return
	}
	cancel()
	<-done
}

// Status reports emulator reachability, the current job and, for the open
// project, the last plan (marked stale when saved files changed) and the
// resources present in the Floci state.
func (r *Runner) Status(ctx context.Context) Status {
	emulator := r.Emulator()
	project := r.source()
	projectID, files := project.ID, project.Files
	status := Status{Emulator: emulator, Endpoint: r.endpoint(emulator), Clouds: []CloudStatus{}, Terraform: r.cfg.Terraform, CanStart: r.canStart(emulator), Deployed: []string{}}
	for _, id := range []string{EmulatorFloci, EmulatorAWS} {
		status.Emulators = append(status.Emulators, EmulatorInfo{ID: id, Name: emulatorName(id), Endpoint: r.endpoint(id), Experimental: id == EmulatorAWS, CanStart: r.canStart(id)})
	}
	instance := ""
	if emulator == EmulatorAWS {
		status.Reachable = r.awsReachable(ctx)
		instance = r.awsInstance()
	}
	used, err := usedClouds(r.stagingDir(emulator, projectID), files, emulator)
	if err != nil {
		status.Blocked = err.Error()
	}
	variables := Variables(files, ReadTFVars(project.Dir))
	if emulator == EmulatorFloci {
		status.Reachable, status.Isolated = true, isolated(used)
		for _, cloud := range used {
			reachable := r.cloudReachable(ctx, cloud)
			status.Clouds = append(status.Clouds, CloudStatus{ID: cloud, Name: cloudNames[cloud], Endpoint: r.cloudEndpoint(cloud), Reachable: reachable})
			status.Reachable = status.Reachable && reachable
		}
	}
	if status.Isolated {
		status.Terraform, status.TerraformVersion, status.CanStart = r.cfg.Docker, terraformVersionPinned, r.canStartClouds(used) == nil
		suggestValues(files, variables)
	} else {
		status.TerraformVersion = r.terraformVersion()
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	for i := range variables {
		if _, ok := r.values[projectID][variables[i].Name]; ok {
			variables[i].Provided = true
		}
	}
	status.Variables = variables
	if r.job != nil {
		job := *r.job
		job.Log = slices.Clone(r.job.Log) // stays [] in JSON when empty
		status.Job = &job
	}
	key := stateKey(emulator, projectID)
	if plan := r.plans[key]; plan != nil {
		copy := *plan
		copy.Stale = plan.Fingerprint != fingerprint(files)
		status.Plan = &copy
	}
	if deployed := r.deployed[key]; deployed != nil && (emulator != EmulatorAWS || r.instances[key] == instance) {
		status.Deployed = append(status.Deployed, deployed...)
	}
	return status
}

// terraformVersion runs `terraform version -json` once per Runner, with the
// sanitized tool environment (no AWS_* or TF_* from the user, checkpoint
// disabled). An empty result is cached too: the binary is not retried.
func (r *Runner) terraformVersion() string {
	r.versionOnce.Do(func() {
		if r.cfg.Terraform != "" {
			r.version = terraformVersion(r.cfg.Terraform, r.toolEnvironment())
		}
	})
	return r.version
}

func terraformVersion(binary string, env []string) string {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, binary, "version", "-json")
	cmd.Env = env
	out, err := cmd.Output()
	if err != nil {
		return ""
	}
	var parsed struct {
		Version string `json:"terraform_version"`
	}
	if json.Unmarshal(out, &parsed) != nil {
		return ""
	}
	return parsed.Version
}

var ErrBusy = errors.New("ya hay una operación de despliegue local en curso")

// Start launches an action in the background. Actions: start, plan, apply,
// destroy, refresh. Apply only executes the saved plan for unchanged files.
// Values set input variables for this and later runs of the project.
func (r *Runner) Start(action, projectID string, values map[string]string) (*Job, error) {
	switch action {
	case "start", "plan", "apply", "destroy", "refresh":
	default:
		return nil, errors.New("acción de despliegue no válida")
	}
	project := r.source()
	current, files := project.ID, project.Files
	if projectID == "" || projectID != current {
		return nil, errors.New("el proyecto abierto cambió; recarga antes de continuar")
	}
	r.mu.Lock()
	emulator := r.emulator
	r.mu.Unlock()
	used, err := usedClouds(r.stagingDir(emulator, projectID), files, emulator)
	if err != nil {
		return nil, err
	}
	inContainer := isolated(used)
	if inContainer && action == "start" {
		if err := r.canStartClouds(used); err != nil {
			return nil, err
		}
	} else if inContainer && r.cfg.Docker == "" {
		return nil, errNoDocker
	}
	if action == "start" && !inContainer && !r.canStart(emulator) {
		if emulator == EmulatorAWS {
			return nil, errors.New("no se encontró Docker en el PATH; AWS Emulator se ejecuta en un contenedor")
		}
		return nil, errors.New("no se encontró la CLI de Floci en el PATH")
	}
	if action != "start" && !inContainer && r.cfg.Terraform == "" {
		return nil, errors.New("no se encontró Terraform ni OpenTofu en el PATH")
	}
	if action != "start" && len(files) == 0 {
		return nil, errors.New("el proyecto no tiene archivos .tf")
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.job != nil && r.job.State == "running" {
		return nil, ErrBusy
	}
	if r.emulator != emulator {
		return nil, errors.New("el emulador cambió; recarga antes de continuar")
	}
	key := stateKey(emulator, projectID)
	if len(values) > 0 {
		known := map[string]bool{}
		for _, v := range Variables(files, nil) {
			known[v.Name] = true
		}
		stored := map[string]string{}
		for name, value := range r.values[projectID] {
			stored[name] = value
		}
		for name, value := range values {
			if !known[name] {
				return nil, fmt.Errorf("la variable %q no está declarada", name)
			}
			if value == "" {
				delete(stored, name)
			} else {
				stored[name] = value
			}
		}
		r.values[projectID] = stored
	}
	vars := map[string]string{}
	for name, value := range r.values[projectID] {
		vars[name] = value
	}
	if action == "apply" {
		plan := r.plans[key]
		if plan == nil {
			return nil, errors.New("genera un plan antes de aplicar")
		}
		if plan.Fingerprint != fingerprint(files) {
			return nil, errors.New("los archivos cambiaron desde el plan; genera uno nuevo")
		}
	}
	r.seq++
	job := &Job{ID: fmt.Sprintf("job-%d", r.seq), Action: action, Emulator: emulator, ProjectID: projectID, State: "running", Log: []string{}, Started: time.Now()}
	ctx, cancel := context.WithTimeout(context.Background(), jobTimeout)
	done := make(chan struct{})
	r.job, r.cancel, r.done = job, cancel, done
	go func() {
		defer close(done)
		r.run(ctx, cancel, job, project, vars)
	}()
	copy := *job
	return &copy, nil
}

func (r *Runner) Cancel() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.job == nil || r.job.State != "running" || r.cancel == nil {
		return false
	}
	r.cancel()
	return true
}

func (r *Runner) logf(job *Job, format string, args ...any) {
	r.mu.Lock()
	defer r.mu.Unlock()
	job.Log = append(job.Log, fmt.Sprintf(format, args...))
	if len(job.Log) > maxLogLines {
		job.Log = job.Log[len(job.Log)-maxLogLines:]
	}
}

func (r *Runner) run(ctx context.Context, cancel context.CancelFunc, job *Job, project Project, vars map[string]string) {
	defer cancel()
	err := r.execute(ctx, job, project, vars)
	r.mu.Lock()
	defer r.mu.Unlock()
	job.Finished = time.Now()
	switch {
	case err == nil:
		job.State = "succeeded"
	case errors.Is(ctx.Err(), context.Canceled):
		job.State, job.Error = "canceled", "Operación cancelada."
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		job.State, job.Error = "failed", "La operación superó el tiempo máximo."
	default:
		job.State, job.Error = "failed", err.Error()
	}
}

func (r *Runner) execute(ctx context.Context, job *Job, project Project, vars map[string]string) error {
	name, files := project.Name, project.Files
	emulator, key := job.Emulator, stateKey(job.Emulator, job.ProjectID)
	if job.Action == "start" {
		if emulator == EmulatorAWS {
			return r.startAWS(ctx, job)
		}
		used, err := usedClouds(r.stagingDir(emulator, job.ProjectID), files, emulator)
		if err != nil {
			return err
		}
		if isolated(used) {
			return r.startClouds(ctx, job, used)
		}
		return r.startFloci(ctx, job)
	}
	dir := r.stagingDir(emulator, job.ProjectID)
	caBundle, instance := "", ""
	if emulator == EmulatorAWS {
		if instance = r.awsInstance(); instance == "" {
			return errors.New("AWS Emulator no está en marcha; inícialo primero")
		}
		caBundle = r.awsCA()
	}
	layout, err := Stage(dir, files, Target{Emulator: emulator, Endpoint: r.endpoint(emulator), CABundle: caBundle}, ReadTFVars(project.Dir), vars)
	if err != nil {
		return err
	}
	if emulator == EmulatorAWS {
		if err := r.resetIfRestarted(job, dir, instance); err != nil {
			return errors.New("no se pudo preparar la copia de trabajo")
		}
	}
	r.logf(job, "Copia de trabajo: %s", dir)
	if layout.Isolated() {
		r.logf(job, "Proyecto %s · Terraform %s en un contenedor: plan, aplicar y destruir no tienen salida a internet.", name, terraformVersionPinned)
	} else {
		r.logf(job, "Endpoint %s: %s · proyecto %s", emulatorName(emulator), r.endpoint(emulator), name)
	}
	for _, cloud := range layout.Clouds {
		if layout.Generated(cloud) {
			r.logf(job, "El proyecto no declara provider %q; se usa uno temporal para %s.", cloud, emulatorName(emulator))
		}
	}
	// Terraform reports an error on every command when this folder is missing.
	if err := errors.Join(os.MkdirAll(r.pluginCache(), 0o700), changeRuntime(dir, layout.Isolated())); err != nil {
		return errors.New("no se pudo preparar la copia de trabajo")
	}
	runtime := r.hostTerraform(dir, emulator, caBundle)
	if layout.Isolated() {
		if runtime, err = r.isolatedTerraform(ctx, dir, layout.Clouds); err != nil {
			return err
		}
	}
	tf := func(args ...string) error {
		r.logf(job, "$ terraform %s", strings.Join(args, " "))
		return r.terraform(ctx, job, runtime, args...)
	}
	if err := tf("init", "-input=false", "-no-color", "-reconfigure"); err != nil {
		return err
	}
	// Modules may bring providers that the project's own files do not show.
	if err := checkInstalled(dir, layout.Clouds); err != nil {
		return err
	}
	switch job.Action {
	case "plan":
		if err := tf("plan", "-input=false", "-no-color", "-out=terradock.tfplan"); err != nil {
			return err
		}
		plan, err := r.readPlan(ctx, runtime)
		if err != nil {
			return err
		}
		plan.ProjectID, plan.Fingerprint, plan.CreatedAt = job.ProjectID, fingerprint(files), time.Now()
		r.mu.Lock()
		r.plans[key] = plan
		r.mu.Unlock()
		r.logf(job, "Plan: %d crear · %d actualizar · %d reemplazar · %d eliminar", plan.Counts["create"], plan.Counts["update"], plan.Counts["replace"], plan.Counts["delete"])
	case "apply":
		err := tf("apply", "-input=false", "-no-color", "terradock.tfplan")
		r.mu.Lock()
		delete(r.plans, key) // a plan file can only be applied once
		r.mu.Unlock()
		if err != nil {
			r.readPartialState(ctx, key, instance, runtime)
			return err
		}
	case "destroy":
		// No refresh: an emulator gap in one resource must not block cleaning up the rest.
		err := tf("destroy", "-input=false", "-no-color", "-auto-approve", "-refresh=false")
		r.mu.Lock()
		delete(r.plans, key)
		r.mu.Unlock()
		if err != nil {
			r.readPartialState(ctx, key, instance, runtime)
			return err
		}
	}
	return r.readState(ctx, key, instance, runtime)
}

// stagingDir is the private copy of a project. Floci keeps its historical
// location so existing state is found again.
func (r *Runner) stagingDir(emulator, projectID string) string {
	if emulator == EmulatorAWS {
		return filepath.Join(r.cfg.StateDir, "aws", safeName(projectID))
	}
	return filepath.Join(r.cfg.StateDir, safeName(projectID))
}

var errNoDocker = errors.New("no se encontró Docker en el PATH; Azure, Google Cloud y Oracle Cloud se simulan en contenedores")

// canStartClouds explains what is missing to start the emulators in used.
func (r *Runner) canStartClouds(used []string) error {
	if r.cfg.Docker == "" {
		return errNoDocker
	}
	if slices.Contains(used, cloudAWS) && r.cfg.Floci == "" && !r.flociReachable(context.Background()) {
		return errors.New("no se encontró la CLI de Floci en el PATH; hace falta para simular AWS")
	}
	return nil
}

// cloudVariables are the prefixes of variables with cloud credentials,
// profiles or endpoints, and of every Terraform setting.
var cloudVariables = []string{"AWS_", "TF_", "ARM_", "AZURE_", "OCI_", "GOOGLE_", "GCLOUD_", "CLOUDSDK_"}

// toolEnvironment is the user's environment without cloudVariables, so real
// credentials, profiles or endpoints never reach a child process.
// CHECKPOINT_DISABLE stops Terraform's update check from calling HashiCorp.
func (r *Runner) toolEnvironment() []string {
	env := make([]string, 0, len(os.Environ())+12)
	for _, kv := range os.Environ() {
		key, _, _ := strings.Cut(kv, "=")
		upper := strings.ToUpper(key)
		if slices.ContainsFunc(cloudVariables, func(prefix string) bool { return strings.HasPrefix(upper, prefix) }) {
			continue
		}
		env = append(env, kv)
	}
	return append(env, "CHECKPOINT_DISABLE=1")
}

// registryVariable reports the TF_* variables kept for Terraform runs: the CLI
// configuration file and registry tokens, so provider mirrors and private
// registries keep working. Every other TF_* (TF_VAR_*, TF_DATA_DIR,
// TF_WORKSPACE, TF_LOG…) is dropped.
func registryVariable(key string) bool {
	upper := strings.ToUpper(key)
	return upper == "TF_CLI_CONFIG_FILE" || strings.HasPrefix(upper, "TF_TOKEN_")
}

// pluginCache keeps downloaded providers, shared by every staging copy.
func (r *Runner) pluginCache() string { return filepath.Join(r.cfg.StateDir, "plugin-cache") }

// environment is the Terraform run environment: the sanitized environment,
// the user's registry settings, and test credentials and endpoints that only
// point at the selected emulator. AWS Emulator serves https with its own CA.
func (r *Runner) environment(dir, emulator, caBundle string) []string {
	missing := filepath.Join(dir, ".no-aws-config")
	env := r.toolEnvironment()
	for _, kv := range os.Environ() {
		if key, _, _ := strings.Cut(kv, "="); registryVariable(key) {
			env = append(env, kv)
		}
	}
	if caBundle != "" {
		env = append(env, "AWS_CA_BUNDLE="+caBundle, "AWS_DISABLE_HOST_PREFIX_INJECTION=true")
	}
	return append(env,
		"AWS_ACCESS_KEY_ID=test", "AWS_SECRET_ACCESS_KEY=test", "AWS_REGION=us-east-1", "AWS_DEFAULT_REGION=us-east-1",
		"AWS_ENDPOINT_URL="+r.endpoint(emulator), "AWS_CONFIG_FILE="+missing, "AWS_SHARED_CREDENTIALS_FILE="+missing,
		"AWS_EC2_METADATA_DISABLED=true",
		"TF_IN_AUTOMATION=1", "TF_INPUT=0",
		"TF_PLUGIN_CACHE_DIR="+r.pluginCache(),
	)
}

func (r *Runner) command(ctx context.Context, job *Job, dir, binary string, env []string, stdin io.Reader, args ...string) error {
	cmd := exec.CommandContext(ctx, binary, args...)
	cmd.Dir, cmd.Stdin = dir, stdin
	if env != nil {
		cmd.Env = env
	}
	cmd.WaitDelay = 5 * time.Second
	return r.stream(job, cmd, filepath.Base(binary)+" "+args[0])
}

// terraform runs one Terraform command and logs its output. Asked to stop,
// Terraform finishes the resources in progress and writes them to its state;
// it is only killed after the grace period.
func (r *Runner) terraform(ctx context.Context, job *Job, tf *terraform, args ...string) error {
	binary, argv, container := tf.prepare(args)
	cmd := exec.CommandContext(ctx, binary, argv...)
	cmd.Dir, cmd.Env, cmd.WaitDelay = tf.dir, tf.env, r.grace
	isolate(cmd)
	cmd.Cancel = func() error {
		if canInterrupt || container != "" {
			r.logf(job, "Deteniendo Terraform: espera a que guarde su estado…")
		}
		if container != "" && r.dockerAfter(ctx, "kill", "--signal", "INT", container) == nil {
			return nil
		}
		return interrupt(cmd)
	}
	name := filepath.Base(binary)
	if container != "" {
		name = "terraform"
	}
	err := r.stream(job, cmd, name+" "+args[0])
	if container != "" && ctx.Err() != nil {
		// Killing the Docker client leaves its container running.
		_ = r.dockerAfter(ctx, "rm", "-f", container)
	}
	return err
}

// stream runs cmd and copies what it prints to the log of the job.
func (r *Runner) stream(job *Job, cmd *exec.Cmd, name string) error {
	reader, writer := io.Pipe()
	cmd.Stdout, cmd.Stderr = writer, writer
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("no se pudo ejecutar %s: %w", name, err)
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		scanner := bufio.NewScanner(reader)
		scanner.Buffer(make([]byte, 64*1024), 1024*1024)
		for scanner.Scan() {
			r.logf(job, "%s", scanner.Text())
		}
		_, _ = io.Copy(io.Discard, reader)
	}()
	err := cmd.Wait()
	writer.Close()
	<-done
	if err != nil {
		return fmt.Errorf("%s terminó con error", name)
	}
	return nil
}

func (tf *terraform) output(ctx context.Context, args ...string) ([]byte, error) {
	binary, argv, _ := tf.prepare(args)
	cmd := exec.CommandContext(ctx, binary, argv...)
	cmd.Dir, cmd.Env = tf.dir, tf.env
	return cmd.Output()
}

func (r *Runner) readPlan(ctx context.Context, tf *terraform) (*Plan, error) {
	out, err := tf.output(ctx, "show", "-json", "terradock.tfplan")
	if err != nil {
		return nil, errors.New("no se pudo leer el plan generado")
	}
	return ParsePlan(out)
}

// readPartialState records what a failed or canceled run left in the emulator.
// The job's context may already be over, so it gets its own time limit.
func (r *Runner) readPartialState(ctx context.Context, key, instance string, tf *terraform) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), stateTimeout)
	defer cancel()
	_ = r.readState(ctx, key, instance, tf)
}

func (r *Runner) readState(ctx context.Context, key, instance string, tf *terraform) error {
	ids := []string{}
	if _, err := os.Stat(filepath.Join(tf.dir, "terraform.tfstate")); err == nil {
		out, err := tf.output(ctx, "show", "-json")
		if err != nil {
			return errors.New("no se pudo leer el estado del emulador")
		}
		ids, err = ParseState(out)
		if err != nil {
			return err
		}
	}
	r.mu.Lock()
	r.deployed[key], r.instances[key] = ids, instance
	r.mu.Unlock()
	return nil
}

// ResourceID maps a root-module Terraform address to the diagram resource ID:
// aws_instance.web[0] and aws_instance.web["a"] both map to aws_instance.web.
// Addresses inside modules and data sources are ignored.
func ResourceID(address string) string {
	if strings.HasPrefix(address, "module.") || strings.HasPrefix(address, "data.") {
		return ""
	}
	if i := strings.IndexByte(address, '['); i >= 0 {
		address = address[:i]
	}
	return address
}

func ParsePlan(data []byte) (*Plan, error) {
	var parsed struct {
		ResourceChanges []struct {
			Address string `json:"address"`
			Mode    string `json:"mode"`
			Change  struct {
				Actions []string `json:"actions"`
			} `json:"change"`
		} `json:"resource_changes"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil {
		return nil, errors.New("el plan JSON no es válido")
	}
	plan := &Plan{Changes: map[string]string{}, Counts: map[string]int{}}
	rank := map[string]int{"": 0, "read": 1, "update": 2, "create": 3, "delete": 4, "replace": 5}
	for _, change := range parsed.ResourceChanges {
		if change.Mode == "data" {
			continue
		}
		action := summarize(change.Change.Actions)
		if action == "" {
			continue
		}
		plan.Counts[action]++
		if id := ResourceID(change.Address); id != "" && rank[action] > rank[plan.Changes[id]] {
			plan.Changes[id] = action
		}
	}
	return plan, nil
}

func summarize(actions []string) string {
	joined := strings.Join(actions, ",")
	switch joined {
	case "create":
		return "create"
	case "update":
		return "update"
	case "delete":
		return "delete"
	case "delete,create", "create,delete":
		return "replace"
	default:
		return ""
	}
}

func ParseState(data []byte) ([]string, error) {
	var parsed struct {
		Values *struct {
			RootModule struct {
				Resources []struct {
					Address string `json:"address"`
					Mode    string `json:"mode"`
				} `json:"resources"`
			} `json:"root_module"`
		} `json:"values"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil {
		return nil, errors.New("el estado JSON no es válido")
	}
	seen := map[string]bool{}
	ids := []string{}
	if parsed.Values == nil {
		return ids, nil
	}
	for _, res := range parsed.Values.RootModule.Resources {
		if res.Mode != "managed" {
			continue
		}
		if id := ResourceID(res.Address); id != "" && !seen[id] {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	return ids, nil
}

func fingerprint(files map[string]string) string {
	names := make([]string, 0, len(files))
	for name := range files {
		names = append(names, name)
	}
	sort.Strings(names)
	h := sha256.New()
	for _, name := range names {
		fmt.Fprintf(h, "%d:%s:%d:%s;", len(name), name, len(files[name]), files[name])
	}
	return hex.EncodeToString(h.Sum(nil))
}

func safeName(id string) string {
	sum := sha256.Sum256([]byte(id))
	clean := regexp.MustCompile(`[^a-zA-Z0-9_-]+`).ReplaceAllString(id, "-")
	if len(clean) > 40 {
		clean = clean[:40]
	}
	return clean + "-" + hex.EncodeToString(sum[:4])
}
