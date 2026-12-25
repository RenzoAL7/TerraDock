//go:build !unix

package floci

import "os/exec"

const canInterrupt = false

func isolate(*exec.Cmd) {}

// interrupt kills the process: Windows has no signal that Go can send to ask
// a single process to stop.
func interrupt(cmd *exec.Cmd) error { return cmd.Process.Kill() }
