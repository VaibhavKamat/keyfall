"""Wait until the Keystream server answers, then open it in the default browser.

Used by run.sh and run.bat. Standard library only, so it works on macOS, Linux and Windows.
"""

import sys
import time
import urllib.request
import webbrowser

url = sys.argv[1]
for _ in range(100):  # up to 20 seconds
    try:
        urllib.request.urlopen(url, timeout=1)
        webbrowser.open(url)
        break
    except OSError:
        time.sleep(0.2)
else:
    print(f"Server did not start; open {url} manually.")
