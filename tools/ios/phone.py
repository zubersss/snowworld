"""Prints the id of the simulated iPhone nearest to an iPhone 15 (852 x 393 points) that this machine has."""
import json, subprocess
found = [(runtime, phone) for runtime, phones in json.loads(subprocess.check_output(['xcrun', 'simctl', 'list', 'devices', 'available', '-j']))['devices'].items() if 'iOS' in runtime for phone in phones if 'iPhone' in phone['name']]
order = ['iPhone 15', 'iPhone 16', 'iPhone 17', 'iPhone 16e', 'iPhone 17 Pro']
found.sort(key=lambda p: (order.index(p[1]['name']) if p[1]['name'] in order else 99, p[0]))
print(found[0][1]['udid'])
