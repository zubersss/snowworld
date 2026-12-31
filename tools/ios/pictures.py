"""For GitHub's build machine: keeps small pictures with the run itself (as a check of their own each), so that the builder can look at them. pictures.py file.jpg ..."""
import base64, json, os, pathlib, subprocess, sys
for path in sys.argv[1:]:
    text = base64.b64encode(open(path, 'rb').read()).decode()
    for q in (30, 20):
        if len(text) > 130000: subprocess.run(['sips', '-s', 'formatOptions', str(q), '--resampleWidth', '850', path], capture_output=True); text = base64.b64encode(open(path, 'rb').read()).decode()
    if len(text) > 130000: print('::warning title=picture::too large', path, len(text)); continue
    body = dict(name='picture ' + pathlib.Path(path).stem, head_sha=os.environ['GITHUB_SHA'], status='completed', conclusion='neutral', output=dict(title=pathlib.Path(path).stem, summary=text[:65000] or '-', text=text[65000:] or '-'))
    r = subprocess.run(['gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-'], input=json.dumps(body), text=True, capture_output=True)
    if r.returncode: print('::warning title=picture::' + (r.stderr or r.stdout)[:300].replace('\n', ' '))
