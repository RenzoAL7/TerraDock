//go:build unix

package floci

import (
	"errors"
	"os"
	"os/exec"
	"syscall"
)

// canInterrupt reports whether interrupt lets the process finish its work.
const canInterrupt = true

// isolate starts cmd in its own session. Ctrl+C in TerraDock's terminal would
// otherwise reach Terraform directly and again through interrupt, and Terraform
// exits without saving its state on the second signal.
func isolate(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
}

// interrupt sends what Ctrl+C sends: SIGINT to the process and its children,
// so a wrapper script (tfenv, asdf…) passes it on.
func interrupt(cmd *exec.Cmd) error {
	err := syscall.Kill(-cmd.Process.Pid, syscall.SIGINT)
	if errors.Is(err, syscall.ESRCH) {
		return os.ErrProcessDone
	}
	return err
}
