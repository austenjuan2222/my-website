import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('service worker leaves flight resources to HTTP cache under subpath hosting',()=>{
  const events={};
  vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{
    URL,self:{location:{origin:'https://example.test'},registration:{scope:'https://example.test/my-website/'},
      addEventListener(name,callback){events[name]=callback;}}
  });
  for(const path of ['data/taiwan/island-v1/index.json','data/taiwan/island-v1/r1c2-map.jpg',
                    'data/taroko/height-inner.png','lab/flyover/shaders.js','lab/flyover/terrain-lod.js']) {
    let intercepted=false;
    events.fetch({request:{method:'GET',url:'https://example.test/my-website/'+path},
      respondWith(){intercepted=true;}});
    assert.equal(intercepted,false,path);
  }
});
