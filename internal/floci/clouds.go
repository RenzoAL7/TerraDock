package floci

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

// Clouds TerraDock can send to an emulator, named after their provider.
const (
	cloudAWS   = "aws"
	cloudAzure = "azurerm"
	cloudOCI   = "oci"
	cloudGCP   = "google"

	DefaultAzureEndpoint = "https://127.0.0.1:4577"
	DefaultGCPEndpoint   = "https://127.0.0.1:4588"
	DefaultOCIEndpoint   = "https://127.0.0.1:4599"

	terraformVersionPinned = "1.17.3"
	terraformImage         = "hashicorp/terraform:" + terraformVersionPinned

	// isolatedNetwork joins the emulators and Terraform. It is a Docker
	// internal network: nothing on it can reach the internet, so a plan or an
	// apply can never touch a real account, whatever the project declares.
	isolatedNetwork = "terradock-floci"

	awsInside      = "http://floci-aws:4566"
	azureHost      = "localhost.floci.io"
	ociHost        = "floci-oci"
	ociNetworkHost = "iaas.us-ashburn-1.oraclecloud.com" // called directly by the provider
	gcpHost        = "floci-gcp"

	cloudHealthTimeout = 60 * time.Second

	// Identifiers the emulators accept. None belongs to a real account.
	azureSubscription = "00000000-0000-0000-0000-000000000001"
	azureTenant       = "00000000-0000-0000-0000-000000000002"
	azureClient       = "11111111-1111-1111-1111-111111111111"
	azureSecret       = "floci-az-dev-secret"
	ociTenancy        = "ocid1.tenancy.oc1..flocilocaltenancy0000000000000000000000000000000000000000"
	ociUser           = "ocid1.user.oc1..terradock"
	ociFingerprint    = "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99"
	ociRegion         = "us-ashburn-1"
	ociImage          = "ocid1.image.oc1.iad.aaaaaaaa5fuzie464sf35n3yfiucdlswsnncv6rx5fuzie464sf35n3yfiuc"
	ociKeyPath        = "/terradock/api_key.pem"
	gcpProject        = "floci-local"
	gcpRegion         = "us-central1"
	gcpZone           = "us-central1-a"
	gcpToken          = "test"
)

// clouds fixes the order used in the interface and in the generated files.
var clouds = []string{cloudAWS, cloudAzure, cloudGCP, cloudOCI}

var cloudNames = map[string]string{cloudAWS: "AWS", cloudAzure: "Azure", cloudGCP: "Google Cloud", cloudOCI: "Oracle Cloud"}

// CloudStatus is one emulator that the open project needs.
type CloudStatus struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Endpoint  string `json:"endpoint"`
	Reachable bool   `json:"reachable"`
}

// cloudEmulator is a Floci container that TerraDock starts itself.
type cloudEmulator struct {
	image, container string
	port             string   // inside the container
	hosts            []string // names Terraform calls it by; the first is in its certificate
	ca               string   // certificate to trust, inside its data folder
	ownCertificate   bool     // TerraDock writes that certificate, for hosts
	env              []string
}

var cloudEmulators = map[string]cloudEmulator{
	cloudAzure: {
		image: "floci/floci-az:0.20.0", container: "terradock-floci-azure", port: "443",
		hosts: []string{azureHost},
		ca:    "tls/floci-az-selfsigned-ca.crt",
		env: append(mocked("FLOCI_AZ_SERVICES_%s_MOCKED=true",
			"ACI", "ACR", "AKS", "APP_SERVICE", "CONTAINER_APPS", "COSMOS", "FUNCTIONS", "MARIA_DB",
			"MYSQL", "POSTGRES", "REDIS", "SERVICE_BUS", "SQL", "VM"),
			"FLOCI_AZ_STORAGE_MODE=persistent",
			"FLOCI_AZ_TLS_ENABLED=true",
			"FLOCI_AZ_PORT=443",
			"FLOCI_AZ_BASE_URL=https://"+azureHost,
			// Names of the storage accounts, vaults and sites of the project.
			"FLOCI_AZ_DNS_EXTRA_SUFFIXES=blob.core.windows.net,queue.core.windows.net,table.core.windows.net,file.core.windows.net,dfs.core.windows.net,web.core.windows.net,vault.azure.net,azurewebsites.net",
		),
	},
	cloudOCI: {
		image: "floci/floci-oci:0.9.1", container: "terradock-floci-oci", port: "4599",
		hosts: []string{ociNetworkHost, ociHost},
		ca:    "tls/cert.pem", ownCertificate: true,
		env: append(mocked("FLOCI_OCI_SERVICES_%s_MOCK=true",
			"ARTIFACTS", "COMPUTE", "CONTAINERINSTANCES", "DATABASE", "FUNCTIONS", "LOADBALANCER",
			"MYSQL", "OKE", "PSQL", "REDIS", "STREAMING"),
			"FLOCI_OCI_STORAGE_MODE=persistent",
			"FLOCI_OCI_STORAGE_PERSISTENT_PATH=/app/data",
			"FLOCI_OCI_HOSTNAME="+ociHost,
			"FLOCI_OCI_TLS_ENABLED=true",
			"FLOCI_OCI_TLS_CERT_PATH=/app/data/tls/cert.pem",
			"FLOCI_OCI_TLS_KEY_PATH=/app/data/tls/key.pem",
		),
	},
	cloudGCP: {
		image: "floci/floci-gcp:0.16.0", container: "terradock-floci-gcp", port: "4588",
		// The provider calls the addresses of the real cloud, which on the
		// isolated network belong to the emulator.
		hosts: append([]string{gcpHost}, googleHosts()...),
		ca:    "tls/cert.pem", ownCertificate: true,
		env: append(mocked("FLOCI_GCP_SERVICES_%s_MOCK=true",
			"BIGQUERY", "CLOUDRUN", "CLOUDSQL", "COMPUTE", "GKE", "KAFKA"),
			"FLOCI_GCP_STORAGE_MODE=persistent",
			"FLOCI_GCP_STORAGE_PERSISTENT_PATH=/app/data",
			"FLOCI_GCP_HOSTNAME="+gcpHost,
			"FLOCI_GCP_DEFAULT_PROJECT_ID="+gcpProject,
			"FLOCI_GCP_TLS_ENABLED=true",
			"FLOCI_GCP_TLS_CERT_PATH=/app/data/tls/cert.pem",
			"FLOCI_GCP_TLS_KEY_PATH=/app/data/tls/key.pem",
		),
	},
}

// googleHosts are the addresses of the Google Cloud services Floci simulates,
// and of other common ones: Floci answers that they do not exist, instead of
// leaving the provider trying to reach them for minutes.
func googleHosts() []string {
	hosts := strings.Fields(`aiplatform alloydb apigateway artifactregistry certificatemanager
		cloudbuild composer dataflow dataproc file memcache networkconnectivity networksecurity
		networkservices notebooks redis servicenetworking spanner vpcaccess workflows
		bigquery bigtableadmin billingbudgets cloudbilling cloudfunctions
		cloudkms cloudresourcemanager cloudscheduler cloudtasks compute container datastore dns
		eventarc firestore ftp iam iamcredentials identitytoolkit logging managedkafka monitoring
		oauth2 pubsub run secretmanager serviceusage sqladmin storage sts www`)
	for i, name := range hosts {
		hosts[i] = name + ".googleapis.com"
	}
	return hosts
}

// mocked keeps the services that would start more containers as simulated
// state, so the emulators run without access to Docker.
func mocked(format string, services ...string) []string {
	out := make([]string, 0, len(services)+8)
	for _, service := range services {
		out = append(out, fmt.Sprintf(format, service))
	}
	return out
}

// ociClients are the clients of the OCI provider that accept another address.
var ociClients = []string{
	"oci_identity.IdentityClient", "oci_object_storage.ObjectStorageClient",
	"oci_queue.QueueAdminClient", "oci_kms.KmsVaultClient", "oci_vault.VaultsClient",
	"oci_secrets.SecretsClient", "oci_streaming.StreamAdminClient",
	"oci_functions.FunctionsManagementClient", "oci_containerengine.ContainerEngineClient",
	"oci_tenantmanagercontrolplane.OrganizationClient", "oci_tenantmanagercontrolplane.LinkClient",
	"oci_tenantmanagercontrolplane.WorkRequestClient", "oci_psql.PostgresqlClient",
	"oci_artifacts.ArtifactsClient", "oci_core.VirtualNetworkClient", "oci_events.EventsClient",
	"oci_ons.NotificationControlPlaneClient", "oci_ons.NotificationDataPlaneClient",
	"oci_monitoring.MonitoringClient", "oci_logging.LoggingManagementClient", "oci_nosql.NosqlClient",
	"oci_dns.DnsClient", "oci_mysql.DbSystemClient", "oci_mysql.MysqlaasClient",
	"oci_mysql.WorkRequestsClient", "oci_container_instances.ContainerInstanceClient",
	"oci_database.DatabaseClient", "oci_redis.RedisClusterClient", "oci_apigateway.GatewayClient",
	"oci_apigateway.DeploymentClient", "oci_apigateway.WorkRequestsClient",
	"oci_load_balancer.LoadBalancerClient", "oci_core.ComputeClient", "oci_core.BlockstorageClient",
	"oci_recovery.DatabaseRecoveryClient",
}

func isolated(used []string) bool {
	return slices.ContainsFunc(used, func(cloud string) bool { return cloud != cloudAWS })
}

func (r *Runner) cloudEndpoint(cloud string) string {
	switch cloud {
	case cloudAzure:
		return r.cfg.AzureEndpoint
	case cloudGCP:
		return r.cfg.GCPEndpoint
	case cloudOCI:
		return r.cfg.OCIEndpoint
	}
	return r.cfg.Endpoint
}

// cloudHome holds what an emulator saves: its resources and certificates.
func (r *Runner) cloudHome(cloud string) string {
	return filepath.Join(r.cfg.StateDir, cloudEmulators[cloud].container)
}

func (r *Runner) cloudCA(cloud string) string {
	return filepath.Join(r.cloudHome(cloud), filepath.FromSlash(cloudEmulators[cloud].ca))
}

// cloudReachable checks that an emulator answers. All but AWS must also
// present the certificate TerraDock knows: another program on that port, or an
// emulator started by hand without isolation, does not count.
func (r *Runner) cloudReachable(ctx context.Context, cloud string) bool {
	if cloud == cloudAWS {
		return r.flociReachable(ctx)
	}
	return healthy(ctx, r.cloudEndpoint(cloud)+"/health", r.cloudCA(cloud), cloudEmulators[cloud].hosts[0])
}

func (r *Runner) flociReachable(ctx context.Context) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, r.cfg.Endpoint+"/", nil)
	if err != nil {
		return false
	}
	resp, err := r.client.Do(req)
	if err != nil {
		return false
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	resp.Body.Close()
	return true
}

// healthy requests url trusting only the certificate in caFile. serverName is
// the name the certificate was issued for ("" when it is the one in url).
func healthy(ctx context.Context, url, caFile, serverName string) bool {
	data, err := os.ReadFile(caFile)
	if err != nil {
		return false
	}
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(data) {
		return false
	}
	transport := &http.Transport{
		TLSClientConfig: &tls.Config{RootCAs: pool, ServerName: serverName, MinVersion: tls.VersionTLS12},
		Proxy:           nil,
	}
	defer transport.CloseIdleConnections()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return false
	}
	resp, err := (&http.Client{Timeout: 1500 * time.Millisecond, Transport: transport}).Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func (r *Runner) docker(ctx context.Context, args ...string) (string, error) {
	cmd := exec.CommandContext(ctx, r.cfg.Docker, args...)
	cmd.Env = r.toolEnvironment()
	out, err := cmd.Output()
	return strings.TrimSpace(string(out)), err
}

// dockerAfter runs a short Docker command for a job that was canceled.
func (r *Runner) dockerAfter(ctx context.Context, args ...string) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	_, err := r.docker(ctx, args...)
	return err
}

// startClouds starts the emulators the project needs that are not running.
func (r *Runner) startClouds(ctx context.Context, job *Job, used []string) error {
	for _, cloud := range used {
		if r.cloudReachable(ctx, cloud) {
			r.logf(job, "Floci para %s ya está en marcha.", cloudNames[cloud])
			continue
		}
		start := r.startCloud
		if cloud == cloudAWS {
			start = func(ctx context.Context, job *Job, _ string) error { return r.startFloci(ctx, job) }
		}
		if err := start(ctx, job, cloud); err != nil {
			return err
		}
	}
	return r.pull(ctx, job, terraformImage)
}

func (r *Runner) startFloci(ctx context.Context, job *Job) error {
	r.logf(job, "$ floci start")
	return r.command(ctx, job, "", r.cfg.Floci, r.toolEnvironment(), nil, "start")
}

func (r *Runner) pull(ctx context.Context, job *Job, image string) error {
	if _, err := r.docker(ctx, "image", "inspect", image); err == nil {
		return nil
	}
	r.logf(job, "$ docker pull %s", image)
	return r.command(ctx, job, "", r.cfg.Docker, r.toolEnvironment(), nil, "pull", image)
}

// startCloud replaces TerraDock's container for a cloud. It runs as the user,
// without privileges or access to Docker, and is published on 127.0.0.1 only.
func (r *Runner) startCloud(ctx context.Context, job *Job, cloud string) error {
	emulator := cloudEmulators[cloud]
	if err := r.ensureNetwork(ctx, true); err != nil {
		return err
	}
	home := r.cloudHome(cloud)
	if err := os.MkdirAll(home, 0o700); err != nil {
		return errors.New("no se pudo preparar la carpeta del emulador")
	}
	if emulator.ownCertificate {
		if err := ensureCertificate(filepath.Join(home, "tls"), emulator.hosts); err != nil {
			return errors.New("no se pudo preparar el certificado del emulador")
		}
	}
	if err := r.pull(ctx, job, emulator.image); err != nil {
		return err
	}
	_, _ = r.docker(ctx, "rm", "-f", emulator.container)
	endpoint, _ := url.Parse(r.cloudEndpoint(cloud))
	args := []string{"run", "-d", "--rm", "--name", emulator.container, "--memory=1g", "--memory-swap=1g"}
	args = append(args, unprivileged()...)
	// The internal network comes first: the emulator answers with the address
	// it has when it starts.
	args = append(args, "--network", isolatedNetwork)
	for _, host := range emulator.hosts {
		args = append(args, "--network-alias", host)
	}
	args = append(args,
		"-p", "127.0.0.1:"+endpoint.Port()+":"+emulator.port,
		"--mount", "type=bind,source="+home+",target=/app/data",
		"-e", "HOME=/tmp")
	for _, kv := range emulator.env {
		args = append(args, "-e", kv)
	}
	args = append(args, emulator.image)
	r.logf(job, "$ docker run -d --rm --name %s … %s", emulator.container, emulator.image)
	if err := r.command(ctx, job, "", r.cfg.Docker, r.toolEnvironment(), nil, args...); err != nil {
		return err
	}
	// Docker only publishes ports of containers that are also on a normal network.
	if _, err := r.docker(ctx, "network", "connect", "bridge", emulator.container); err != nil {
		return errors.New("no se pudo conectar el emulador a la red de Docker")
	}
	deadline := time.Now().Add(cloudHealthTimeout)
	for !r.cloudReachable(ctx, cloud) {
		if time.Now().After(deadline) {
			return errors.New("Floci para " + cloudNames[cloud] + " no respondió a tiempo; revisa `docker logs " + emulator.container + "`")
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(300 * time.Millisecond):
		}
	}
	r.logf(job, "Floci para %s listo en %s", cloudNames[cloud], r.cloudEndpoint(cloud))
	return nil
}

func unprivileged() []string {
	args := []string{"--cap-drop", "ALL", "--security-opt", "no-new-privileges"}
	if uid := os.Getuid(); uid >= 0 { // -1 on Windows
		args = append(args, "--user", fmt.Sprintf("%d:%d", uid, os.Getgid()))
	}
	return args
}

// ensureNetwork checks that the isolated network has no way out before
// anything runs on it, creating it when create is set.
func (r *Runner) ensureNetwork(ctx context.Context, create bool) error {
	inspect := func() (string, error) {
		return r.docker(ctx, "network", "inspect", "-f", "{{.Internal}}", isolatedNetwork)
	}
	internal, err := inspect()
	if err != nil && create {
		_, failed := r.docker(ctx, "network", "create", "--internal", isolatedNetwork)
		// Another TerraDock may have created it in the meantime.
		if internal, err = inspect(); err != nil && failed != nil {
			return errors.New("no se pudo crear la red de Docker; comprueba que Docker esté en marcha")
		}
	}
	if err != nil {
		return errors.New("falta la red de Docker de los emuladores; inícialos desde esta pestaña")
	}
	if internal != "true" {
		return errors.New("la red de Docker " + isolatedNetwork + " tiene salida a internet, así que TerraDock no la usa; bórrala con `docker network rm " + isolatedNetwork + "`")
	}
	return nil
}

// changeRuntime drops the lock file when a copy used in a container goes back
// to the Terraform of this computer: it only has checksums for Linux.
func changeRuntime(dir string, isolated bool) error {
	marker := filepath.Join(dir, ".terradock-container")
	if isolated {
		return os.WriteFile(marker, nil, 0o600)
	}
	if err := os.Remove(marker); errors.Is(err, os.ErrNotExist) {
		return nil
	} else if err != nil {
		return err
	}
	if err := os.Remove(filepath.Join(dir, ".terraform.lock.hcl")); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

// terraform is one way of running Terraform on a staging copy.
type terraform struct {
	dir     string
	env     []string
	prepare func(args []string) (binary string, argv []string, container string)
}

// hostTerraform runs the user's binary. Only used for projects with AWS alone.
func (r *Runner) hostTerraform(dir, emulator, caBundle string) *terraform {
	return &terraform{dir: dir, env: r.environment(dir, emulator, caBundle), prepare: func(args []string) (string, []string, string) {
		return r.cfg.Terraform, args, ""
	}}
}

// isolatedTerraform runs Terraform in a container. Only init reaches the
// internet, to download providers and modules; plan, apply and destroy run on
// the isolated network with test credentials, without the user's home folder.
func (r *Runner) isolatedTerraform(ctx context.Context, dir string, used []string) (*terraform, error) {
	for _, cloud := range used {
		if !r.cloudReachable(ctx, cloud) {
			return nil, fmt.Errorf("Floci para %s no está en marcha; inícialo primero", cloudNames[cloud])
		}
	}
	if err := r.ensureNetwork(ctx, false); err != nil {
		return nil, err
	}
	network := []string{"--network", isolatedNetwork}
	var trusted bytes.Buffer
	for _, cloud := range used {
		if cloud == cloudAWS {
			if err := r.joinFloci(ctx); err != nil {
				return nil, err
			}
			continue
		}
		ca, err := os.ReadFile(r.cloudCA(cloud))
		if err != nil {
			return nil, errors.New("no se pudo leer el certificado del emulador")
		}
		trusted.Write(ca)
		if cloud == cloudAzure {
			// Azure gives every storage account and vault its own name.
			address, err := r.docker(ctx, "inspect", "-f", `{{with index .NetworkSettings.Networks "`+isolatedNetwork+`"}}{{.IPAddress}}{{end}}`, cloudEmulators[cloud].container)
			if err != nil || address == "" {
				return nil, errors.New("Floci para Azure no está en la red de TerraDock; inícialo desde esta pestaña")
			}
			network = append(network, "--dns", address)
		}
	}
	trust := filepath.Join(r.cfg.StateDir, "trust")
	if err := errors.Join(
		os.MkdirAll(trust, 0o700),
		os.WriteFile(filepath.Join(trust, "ca.pem"), trusted.Bytes(), 0o600),
		ensureKey(filepath.Join(trust, "api_key.pem")),
	); err != nil {
		return nil, errors.New("no se pudo preparar la copia de trabajo")
	}

	common := append([]string{"run", "--rm"}, unprivileged()...)
	common = append(common, "-w", "/work",
		"--mount", "type=bind,source="+dir+",target=/work",
		"--mount", "type=bind,source="+r.pluginCache()+",target=/plugins",
		"--mount", "type=bind,source="+trust+",target=/terradock,readonly")
	for _, kv := range isolatedEnvironment(used) {
		common = append(common, "-e", kv)
	}
	env := r.toolEnvironment()
	var tokens []string // by name only: their values must not show in the process list
	for _, kv := range os.Environ() {
		if key, _, _ := strings.Cut(kv, "="); strings.HasPrefix(strings.ToUpper(key), "TF_TOKEN_") {
			env = append(env, kv)
			tokens = append(tokens, "-e", key)
		}
	}
	return &terraform{dir: dir, env: env, prepare: func(args []string) (string, []string, string) {
		container := fmt.Sprintf("terradock-terraform-%d-%d", os.Getpid(), time.Now().UnixNano())
		argv := append(slices.Clone(common), "--name", container)
		switch args[0] {
		case "init":
			argv = append(argv, tokens...)
		case "show":
			argv = append(argv, "--network", "none")
		default:
			argv = append(argv, network...)
			argv = append(argv, "-e", "SSL_CERT_FILE=/terradock/ca.pem")
		}
		argv = append(argv, terraformImage)
		return r.cfg.Docker, append(argv, args...), container
	}}, nil
}

// joinFloci connects the AWS emulator the user runs to the isolated network.
func (r *Runner) joinFloci(ctx context.Context) error {
	endpoint, _ := url.Parse(r.cfg.Endpoint)
	ids, err := r.docker(ctx, "ps", "-q", "--filter", "publish="+endpoint.Port())
	id, _, _ := strings.Cut(ids, "\n")
	if err != nil || id == "" {
		return errors.New("Floci para AWS tiene que ejecutarse en este Docker para usarlo junto a otras nubes")
	}
	networks, err := r.docker(ctx, "inspect", "-f", "{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}", id)
	if err == nil && slices.Contains(strings.Fields(networks), isolatedNetwork) {
		return nil
	}
	if _, err := r.docker(ctx, "network", "connect", "--alias", "floci-aws", isolatedNetwork, id); err != nil {
		return errors.New("no se pudo conectar Floci para AWS con los demás emuladores")
	}
	return nil
}

// isolatedEnvironment is everything Terraform receives inside its container.
func isolatedEnvironment(used []string) []string {
	env := []string{
		"HOME=/tmp", "CHECKPOINT_DISABLE=1", "TF_IN_AUTOMATION=1", "TF_INPUT=0", "TF_PLUGIN_CACHE_DIR=/plugins",
		// The same copy may also be used by the Terraform of this computer.
		"TF_DATA_DIR=.terraform-docker",
		// Use what is already downloaded. Replacing it would fail while
		// another project is being deployed with the same provider.
		"TF_PLUGIN_CACHE_MAY_BREAK_DEPENDENCY_LOCK_FILE=1",
	}
	if slices.Contains(used, cloudAWS) {
		env = append(env, "AWS_ACCESS_KEY_ID=test", "AWS_SECRET_ACCESS_KEY=test", "AWS_REGION=us-east-1",
			"AWS_ENDPOINT_URL="+awsInside, "AWS_EC2_METADATA_DISABLED=true")
	}
	if slices.Contains(used, cloudGCP) {
		// For what the project does not say: its own provider block wins.
		env = append(env, "GOOGLE_OAUTH_ACCESS_TOKEN="+gcpToken, "GOOGLE_PROJECT="+gcpProject,
			"GOOGLE_REGION="+gcpRegion, "GOOGLE_ZONE="+gcpZone)
	}
	if slices.Contains(used, cloudOCI) {
		overrides := make([]string, 0, len(ociClients))
		for _, client := range ociClients {
			overrides = append(overrides, client+"=http://"+ociHost+":4599")
		}
		// The names are the provider's own, not variables of the project.
		env = append(env, "TF_VAR_CLIENT_HOST_OVERRIDES="+strings.Join(overrides, ";"), "TF_VAR_custom_cert_location=/terradock/ca.pem")
	}
	return env
}

// ensureKey writes the RSA key that signs requests to the OCI emulator.
func ensureKey(path string) error {
	if _, err := os.Stat(path); err == nil {
		return nil
	}
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		return err
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return err
	}
	return os.WriteFile(path, pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der}), 0o600)
}

// ensureCertificate writes a self-signed certificate for hosts, unless the one
// there is still good for a month. Only Terraform's container trusts it.
func ensureCertificate(dir string, hosts []string) error {
	certFile, keyFile := filepath.Join(dir, "cert.pem"), filepath.Join(dir, "key.pem")
	if pair, err := tls.LoadX509KeyPair(certFile, keyFile); err == nil {
		if cert, err := x509.ParseCertificate(pair.Certificate[0]); err == nil && time.Until(cert.NotAfter) > 30*24*time.Hour {
			return nil
		}
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return err
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 120))
	if err != nil {
		return err
	}
	template := &x509.Certificate{
		SerialNumber: serial, Subject: pkix.Name{CommonName: "TerraDock Floci"}, DNSNames: hosts,
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(2, 0, 0),
		KeyUsage:    x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IsCA:        true, BasicConstraintsValid: true,
	}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		return err
	}
	encoded, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return err
	}
	return errors.Join(
		os.MkdirAll(dir, 0o700),
		os.WriteFile(keyFile, pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: encoded}), 0o600),
		os.WriteFile(certFile, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0o600),
	)
}
