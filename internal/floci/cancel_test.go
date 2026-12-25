//go:build unix

package floci

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// applyRunner returns a runner with a reviewed plan and a fake Terraform whose
// `apply` runs the given shell lines. `show` reports aws_vpc.main as deployed.
func applyRunner(t *testing.T, grace time.Duration, apply string) (*Runner, string) {
	t.Helper()
	dir := t.TempDir()
	binary := filepath.Join(dir, "terraform")
	script := `#!/bin/sh
[ "$1" = version ] || [ -d "$TF_PLUGIN_CACHE_DIR" ] || touch "` + dir + `/no-plugin-cache"
case "$1" in
show) echo '{"values":{"root_module":{"resources":[{"address":"aws_vpc.main","mode":"managed"}]}}}' ;;
apply)
` + apply + `
;;
esac
`
	if err := os.WriteFile(binary, []byte(script), 0o700); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{"main.tf": "resource \"aws_vpc\" \"main\" {}\n"}
	r, err := New(Config{StateDir: filepath.Join(dir, "state"), Terraform: binary, Endpoint: "http://127.0.0.1:1"}, func() Project { return Project{ID: "p1", Files: files} })
	if err != nil {
		t.Fatal(err)
	}
	r.grace = grace
	r.plans[stateKey(EmulatorFloci, "p1")] = &Plan{Fingerprint: fingerprint(files)}
	if _, err := r.Start("apply", "p1", nil); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "apply to begin", func() bool {
		_, err := os.Stat(filepath.Join(dir, "applying"))
		return err == nil
	})
	return r, dir
}

const signals = `	log="$(dirname "$0")"
	trap 'echo x >> "$log/signals"; sleep 0.3; touch terraform.tfstate; exit 1' INT
	touch "$log/applying"
	while :; do sleep 0.05; done`

func TestCancelLetsTerraformSaveItsState(t *testing.T) {
	r, dir := applyRunner(t, stopGrace, signals)
	if !r.Cancel() {
		t.Fatal("nothing to cancel")
	}
	waitFor(t, "the canceled apply", func() bool { return r.Status(context.Background()).Job.State != "running" })
	status := r.Status(context.Background())
	if status.Job.State != "canceled" {
		t.Fatalf("job = %+v", status.Job)
	}
	if got, _ := os.ReadFile(filepath.Join(dir, "signals")); string(got) != "x\n" {
		t.Fatalf("terraform received %q, want exactly one interrupt", got)
	}
	// What the interrupted apply did create is still shown as deployed.
	if len(status.Deployed) != 1 || status.Deployed[0] != "aws_vpc.main" {
		t.Fatalf("deployed = %v", status.Deployed)
	}
	if !strings.Contains(strings.Join(status.Job.Log, "\n"), "Deteniendo Terraform") {
		t.Fatalf("log = %q", status.Job.Log)
	}
	if _, err := os.Stat(filepath.Join(dir, "no-plugin-cache")); err == nil {
		t.Fatal("terraform ran before its plugin cache folder existed")
	}
}

func TestCloseWaitsForTerraform(t *testing.T) {
	r, _ := applyRunner(t, stopGrace, signals)
	r.Close()
	if job := r.Status(context.Background()).Job; job.State != "canceled" {
		t.Fatalf("Close returned with the job %s", job.State)
	}
	r.Close() // closing again is harmless
}

func TestCancelKillsATerraformThatDoesNotStop(t *testing.T) {
	r, _ := applyRunner(t, 200*time.Millisecond, `	trap '' INT
	touch "$(dirname "$0")/applying"
	while :; do sleep 0.05; done`)
	began := time.Now()
	r.Close()
	if waited := time.Since(began); waited > 5*time.Second {
		t.Fatalf("Close took %s", waited)
	}
	if job := r.Status(context.Background()).Job; job.State != "canceled" {
		t.Fatalf("job = %+v", job)
	}
}
