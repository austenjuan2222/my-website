import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('JSON manifest matches canonical Git bytes published by Pages',()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const folder='data/taiwan/island-v1/';
  const report=JSON.parse(readFileSync(new URL('../'+folder+'build-report.json',import.meta.url),'utf8'));
  for(const [name,expected] of Object.entries(report.sha256).filter(([name])=>name.endsWith('.json'))) {
    const published=execFileSync('git',['show',':'+folder+name],{cwd:root});
    assert.equal(published.includes(Buffer.from('\r\n')),false,name+' must use LF');
    assert.equal(createHash('sha256').update(published).digest('hex'),expected,name+' checksum');
  }
  assert.equal(Object.hasOwn(report.sha256,'build-report.json'),false,'manifest cannot hash itself');
});
