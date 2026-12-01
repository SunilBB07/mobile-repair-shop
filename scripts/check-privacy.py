#!/usr/bin/env python3
"""Conservative working-tree literal scan; not a Git-history or security audit."""
from pathlib import Path
import re
import subprocess

paths = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z']).decode().split('\0')
email = re.compile(r'[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})')
phone = re.compile(r'(?<![\w])\+?\d[\d ()-]{8,20}\d(?![\w])')
secrets = re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|xox[baprs]-[A-Za-z0-9-]{20,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----')
# Synthetic Luhn regression fixtures are not phone numbers or customer device IDs.
allowed_numbers = {'111111111111119', '123456789012347'}
# Only the explicitly fictional demo range is allowed, not arbitrary phone literals.
allowed_demo_numbers = {str(9000000000 + i) for i in range(100)}
allowed_demo_numbers |= {'91' + number for number in allowed_demo_numbers}
findings = []
scanned = 0
binary = 0
for name in sorted(set(paths)):
    if not name or not Path(name).is_file():
        continue
    try:
        text = Path(name).read_text()
    except UnicodeError:
        binary += 1
        continue
    scanned += 1
    for n, line in enumerate(text.splitlines(), 1):
        for match in email.finditer(line):
            if match.group(1).lower() not in {'example.com', 'example.org', 'example.net'}:
                findings.append((name, n, 'non-placeholder email'))
        # SVG path coordinates are geometry, not contact literals.
        phone_text = re.sub(r'\bd="[^"]*"', '', line) if name.endswith('.svg') else line
        for match in phone.finditer(phone_text):
            digits = re.sub(r'\D', '', match.group())
            if 10 <= len(digits) <= 15 and digits not in allowed_numbers and digits not in allowed_demo_numbers:
                findings.append((name, n, 'phone-like numeric literal (review required)'))
        if secrets.search(line):
            findings.append((name, n, 'credential-like literal'))
        if re.search('od' + 'hav', line, re.IGNORECASE):
            findings.append((name, n, 'legacy shop branding'))
for name, line, kind in findings:
    print(f'{name}:{line}: {kind}')  # Never echo a suspected secret.
print(f'Scanned {scanned} text files; skipped {binary} binary files; findings: {len(findings)}')
print('Example-domain contacts, the fictional demo phone range and two synthetic Luhn fixtures are allowed. Review images and history separately.')
raise SystemExit(bool(findings))
