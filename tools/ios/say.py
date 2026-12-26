"""For GitHub's build machine: puts a file's text (or a small picture) into the run's own notes, where the builder can read it without downloading anything.
say.py notice "title" file [most characters]    say.py picture "title" file.jpg"""
import base64, sys
kind, title, path = sys.argv[1:4]
if kind == 'picture': text, kind = 'data:image/jpeg;base64,' + base64.b64encode(open(path, 'rb').read()).decode(), 'notice'
else: text = open(path, errors='replace').read()[-int(sys.argv[4] if len(sys.argv) > 4 else 6000):]
print(f'::{kind} title={title}::' + text.replace('%', '%25').replace('\r', '').replace('\n', '%0A'))
