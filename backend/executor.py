import docker
import re
import json

client = docker.from_env()

SANDBOX_IMAGE = "linux-executor-sandbox"

BLOCKED_PATTERNS = [
    r"rm\s+-rf\s+/",
    r"mkfs",
    r"dd\s+.*of=/dev/",
    r":\(\)\s*{\s*:\|:&\s*};",   # fork bomb
    r"chmod\s+-R\s+777\s+/",
    r"wget.*\|.*sh",
    r"curl.*\|.*sh",
    r">/dev/sd",
    r"shutdown",
    r"reboot",
    r"halt",
    r"poweroff",
    r"docker",
    r"kubectl",
]


def is_command_blocked(command: str) -> bool:
    for pattern in BLOCKED_PATTERNS:
        if re.search(pattern, command, re.IGNORECASE):
            return True
    return False


class SandboxSession:
    """
    Manages a single long-lived container for one WebSocket session.
    All commands are exec'd inside the same container so state persists.
    Includes security hardening to restrict permissions.
    """

    def __init__(self, username: str):
        self.username = username
        self.container = None
        self._cwd = "/home/appuser"

    def start(self):
        """Spin up the sandbox container with strict security limits."""
        self.container = client.containers.run(
            image=SANDBOX_IMAGE,
            command=["sleep", "infinity"],
            detach=True,
            remove=False,
            network_disabled=True,
            mem_limit="128m",
            nano_cpus=500_000_000,
            user="appuser",
            stdin_open=True,
            tty=False,
            # --- Security Hardening ---
            cap_drop=["ALL"],
            security_opt=["no-new-privileges"],
            pids_limit=50,
            storage_opt={"size": "100M"} if client.info().get('Driver') == 'overlay2' else None,
        )

    def stop(self):
        """Remove the container when the session ends."""
        if self.container:
            try:
                self.container.remove(force=True)
            except Exception:
                pass
            self.container = None

    def exec_command(self, command: str):
        """
        Run a single command inside the persistent container.
        Updates self._cwd if it succeeds.
        """
        if is_command_blocked(command):
            yield "\r\n\x1b[1;31m[BLOCKED] This command is not allowed for security reasons.\x1b[0m\r\n"
            return

        # Use a more robust sentinel to track CWD changes
        PWD_SENTINEL = "__CWD_UPDATE__"
        # We run the command and then echo the current directory.
        # We use a subshell to ensure we capture the directory even if command fails.
        wrapped = f'{command}; echo "{PWD_SENTINEL}$PWD"'

        try:
            # Create the exec instance
            exec_id = client.api.exec_create(
                container=self.container.id,
                cmd=["bash", "-c", wrapped],
                stdout=True,
                stderr=True,
                workdir=self._cwd,
                user="appuser",
            )["Id"]

            # Stream output
            output_gen = client.api.exec_start(exec_id, stream=True)

            buffer = ""
            for chunk in output_gen:
                if chunk:
                    decoded = chunk.decode("utf-8", errors="replace")
                    buffer += decoded
                    
                    # Split into lines and process
                    if "\n" in buffer:
                        lines = buffer.split("\n")
                        for line in lines[:-1]:
                            if PWD_SENTINEL in line:
                                # Update internal CWD
                                new_cwd = line.split(PWD_SENTINEL)[-1].strip()
                                if new_cwd:
                                    self._cwd = new_cwd
                            else:
                                yield line + "\r\n"
                        buffer = lines[-1]

            # Process remaining buffer
            if buffer:
                if PWD_SENTINEL in buffer:
                    new_cwd = buffer.split(PWD_SENTINEL)[-1].strip()
                    if new_cwd:
                        self._cwd = new_cwd
                else:
                    yield buffer

            # Get exit code
            inspect = client.api.exec_inspect(exec_id)
            exit_code = inspect.get("ExitCode", 0)
            if exit_code != 0:
                yield f"\r\n\x1b[33m[Exit code: {exit_code}]\x1b[0m\r\n"

        except Exception as e:
            yield f"\r\n\x1b[1;31m[Error] {str(e)}\x1b[0m\r\n"

    @property
    def cwd(self) -> str:
        return self._cwd
