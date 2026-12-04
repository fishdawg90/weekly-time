import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='https://fishdawg90.github.io';
const identity=(m,path)=>{const start=new URL(m.start_url,origin+path);return new URL(m.id,start.origin+'/').href;};
test('installed Weekly and Expenses have distinct explicit path identities',async()=>{
 const weekly=JSON.parse(await readFile(new URL('../docs/manifest.webmanifest',import.meta.url),'utf8'));
 const expenses=JSON.parse(await readFile(new URL('../docs/expenses/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(weekly.id,'/weekly-time/');assert.equal(weekly.start_url,'/weekly-time/');assert.equal(weekly.scope,'/weekly-time/');
 assert.equal(identity(weekly,'/weekly-time/manifest.webmanifest'),origin+'/weekly-time/');
 assert.equal(identity(expenses,'/weekly-time/expenses/manifest.webmanifest'),origin+'/weekly-time/expenses/');
 assert.notEqual(identity(weekly,'/weekly-time/manifest.webmanifest'),identity(expenses,'/weekly-time/expenses/manifest.webmanifest'));
 assert.notEqual(identity(weekly,'/weekly-time/manifest.webmanifest'),origin+'/');
});
test('legacy dot ID resolves to shared origin, not the repository path',()=>{assert.equal(identity({id:'./',start_url:'./'},'/fieldnote-offline/manifest.webmanifest'),origin+'/');assert.equal(identity({id:'./',start_url:'./'},'/weekly-time/manifest.webmanifest'),origin+'/');});
test('updated manifest bypasses the previously cached unversioned manifest',async()=>{const html=await readFile(new URL('../docs/index.html',import.meta.url),'utf8'),sw=await readFile(new URL('../docs/sw.js',import.meta.url),'utf8');assert(html.includes('manifest.webmanifest?v=7'));assert(sw.includes('manifest.webmanifest?v=7'));assert(sw.includes('weekly-shell-v7'));});
