#!/usr/bin/env python3
"""Logic tests T01-T06 from the design doc (+ UI file smoke checks). Exit 0 on success."""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def run(arg, mode=''):
    out = subprocess.run(['node', os.path.join(ROOT, 'tests', 'run_logic.js'), json.dumps(arg), mode], capture_output=True, text=True, check=True).stdout
    return json.loads(out)
fails = []; n = 0
def check(name, cond, info=''):
    global n; n += 1
    if not cond: fails.append(f'{name} {info}')
    print(('PASS' if cond else 'FAIL'), name, info)
r = run(dict(incomeMan=350, health='kyokai', savingsMan=100, type='term', premium=3000, years=20, rate=4))
check('T01 limit 61,500', r['highCost'] == 61500 and r['tier'] == 'e', r['highCost'])
check('T01 covered by savings', r['covered'] and r['verdict'] == 'enough')
r = run(dict(incomeMan=500, health='kenpo', hasFuka=True, fukaCap=25000, savingsMan=150, type='savings', premium=18000, years=20, rate=4))
check('T02 fuka trap + review', r['verdict'] == 'review' and any('付加給付' in t for t in r['traps']) and r['effective'] == 25000)
check('T02 NISA FV > premiums', r['nisaFV'] > r['totalPremium'], r['nisaFV'])
r = run(dict(incomeMan=400, health='kokuho', savingsMan=30, type='none', premium=0))
check('T03 kokuho no sick pay + minimal', r['sickPay'] == 0 and r['verdict'] == 'minimal' and any('国保' in t for t in r['traps']))
r = run(dict(incomeMan=850, health='kyokai', totalMedical=1000000, savingsMan=100, type='none', premium=0))
check('T04 183,130', r['highCost'] == 183130 and r['tier'] == 'i', r['highCost'])
check('T05 special deduction 55,000', run(dict(x=100000, special=True), 'raw')['ded'] == 55000)
check('T05 normal deduction 40,000', run(dict(x=100000, special=False), 'raw')['ded'] == 40000)
r = run(dict(incomeMan=0, health='kyokai', savingsMan=0, type='none', premium=0))
check('T06 no NaN with zeros', 'NaN' not in json.dumps(r) and r['nisaFV'] == 0 and r['breakevenDays'] == 0)
r = run(dict(incomeMan='', health='kokuho', savingsMan='', type='term', premium='', rate=''))
check('T06b empty strings safe', 'null' not in json.dumps(r).replace('"sickPayNote"', ''))
check('FV 15000x20y4% ~ 5.5M', 5.3e6 < run(dict(m=15000, r=4, y=20), 'raw')['fv'] < 5.6e6, run(dict(m=15000, r=4, y=20), 'raw')['fv'])
check('tier non-taxable', run(dict(tier='o', cost=1000000), 'raw')['highCost'] == 36900)
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
check('disclaimer + badge present', '概算シミュレーション' in html and '参考目安（2026年12月時点）' in html)
check('no external CDN/ASP links', 'http' not in html and 'cdn' not in html.lower())
check('localStorage key', 'medical_insurance_vs_public_checker_v1' in open(os.path.join(ROOT, 'app.js'), encoding='utf-8').read())
print(f'\n{n - len(fails)}/{n} passed'); sys.exit(1 if fails else 0)
