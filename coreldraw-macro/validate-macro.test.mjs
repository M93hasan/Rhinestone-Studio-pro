import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const macroDir = path.resolve('coreldraw-macro');
const macroFiles = [
  'modStoneCatalog.bas',
  'modGeometry.bas',
  'modLayoutEngine.bas',
  'modCadBridge.bas',
  'modRhinestoneMain.bas',
  'frmRhinestoneStudio.frm',
];

test('all CorelDRAW VBA macro files exist, use Option Explicit, and contain pure 7-bit ASCII without .frx binary deps', () => {
  for (const file of macroFiles) {
    const content = fs.readFileSync(path.join(macroDir, file), 'utf8');
    assert.ok(content.includes('Option Explicit'), `${file} must include Option Explicit`);
    assert.ok(content.includes('Attribute VB_Name ='), `${file} must include Attribute VB_Name`);
    assert.equal(/[^\x00-\x7F]/.test(content), false, `${file} must stay 7-bit ASCII to avoid Windows VBA codepage corruption`);
    assert.equal(/OleObjectBlob/i.test(content), false, `${file} must not reference binary .frx OleObjectBlob`);
    assert.equal(/\+=|-=|\bContinue\s+(For|Do)\b/i.test(content), false, `${file} contains non-VBA operators/keywords`);
    assert.equal(/\bDeclare\b/i.test(content), false, `${file} should avoid Win32 Declare calls for 32/64-bit X7+ portability`);
  }
});

test('all Tr() placeholders used across VBA files are handled in modStoneCatalog.bas', () => {
  const catalogSrc = fs.readFileSync(path.join(macroDir, 'modStoneCatalog.bas'), 'utf8');
  const supported = new Set(
    Array.from(catalogSrc.matchAll(/Replace\$\(s,\s*"(\{[a-zA-Z]+\})"/g)).map((m) => m[1]),
  );

  for (const file of macroFiles) {
    const content = fs.readFileSync(path.join(macroDir, file), 'utf8');
    for (const match of content.matchAll(/Tr\("([^"]*)"\)/g)) {
      const tokens = match[1].match(/\{[a-zA-Z]+\}/g) ?? [];
      for (const token of tokens) {
        assert.ok(supported.has(token), `${file} uses unsupported Tr() token ${token}`);
      }
    }
  }
});

test('frmRhinestoneStudio mode catalog and modLayoutEngine support all 15 layout modes', () => {
  const frmSrc = fs.readFileSync(path.join(macroDir, 'frmRhinestoneStudio.frm'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(macroDir, 'modLayoutEngine.bas'), 'utf8');
  const expectedModes = [
    'natural-mixed',
    'natural-sparse',
    'free-mix',
    'density-gradient',
    'size-gradient',
    'diagonal-rows',
    'border-fill',
    'circular',
    'spiral',
    'radial-outward',
    'double-line',
    'line',
    'contour',
    'grid',
    'honeycomb',
  ];

  for (const mode of expectedModes) {
    assert.ok(frmSrc.includes(`"${mode}"`), `frmRhinestoneStudio.frm missing mode ${mode}`);
    assert.ok(
      engineSrc.includes(`"${mode}"`) || mode === 'natural-mixed',
      `modLayoutEngine.bas missing mode ${mode}`,
    );
  }
});
