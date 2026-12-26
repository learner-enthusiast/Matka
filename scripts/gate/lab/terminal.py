"""Runs a command in a terminal of its own and passes on what it prints.

Some sign-ins refuse to run without a terminal. This types nothing into it.
Output, time and lifetime are limited: python3 terminal.py SECONDS COMMAND...
"""

import os
import pty
import select
import signal
import sys
import time

limit = time.monotonic() + float(sys.argv[1])
child, terminal = pty.fork()
if child == 0:
    os.execvp(sys.argv[2], sys.argv[2:])
left = 200_000
while time.monotonic() < limit and left > 0 and os.getppid() != 1:
    if not select.select([terminal], [], [], 0.5)[0]:
        continue
    try:
        data = os.read(terminal, 4096)
    except OSError:
        break
    if not data:
        break
    left -= len(data)
    os.write(1, data)
else:
    os.kill(child, signal.SIGKILL)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(child, 0)[1]) & 255)
