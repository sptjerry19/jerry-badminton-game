import {expect,it} from 'vitest';
import {WardrobeStore,balanceFor} from '../src/wardrobe/WardrobeStore';
import {defaultOutfit} from '../src/wardrobe/WardrobeCatalog';

function fixture(){
 const records=new Map<string,string>();
 const create=()=>new WardrobeStore(()=>({
  getItem:key=>records.get(key)??null,
  setItem:(key,value)=>{records.set(key,value);},
 }));
 return {create,store:create(),records};
}
it('keeps purchases and saved outfits in one profile across reloads',()=>{
 const {store,create}=fixture(),yellow={...defaultOutfit(),shirt:'shirt-preview'};
 expect(()=>store.apply('me',yellow)).toThrow();
 expect(balanceFor(store.buy('me',yellow.shirt))).toBe(1600);
 expect(store.open('me').equipped).toEqual(defaultOutfit());
 store.apply('me',yellow);
 const saved=store.savePreset('me','Hè').presets[1];
 const loaded=create();
 expect(loaded.open('me').equipped).toEqual(yellow);
 expect(loaded.restore('me',saved.id).equipped).toEqual(yellow);
 expect(balanceFor(loaded.open('other'))).toBe(2450);
 expect(()=>loaded.apply('other',yellow)).toThrow();
 expect(()=>loaded.apply('me',{...yellow,racket:yellow.shirt})).toThrow();
});
it('rejects duplicate, unknown and unaffordable purchases without spending',()=>{
 const {store}=fixture();
 store.buy('me','racket-d');
 for(const id of ['racket-d','racket-c','none','shirt-a'])expect(()=>store.buy('me',id)).toThrow();
 expect(balanceFor(store.open('me'))).toBe(1050);
});
it('opens an older wardrobe without changing existing gear',()=>{
 const {store,records}=fixture(),equipped={...defaultOutfit(),shirt:'shirt-b'};
 records.set('badminton.wardrobe.me',JSON.stringify({version:1,equipped,presets:[]}));
 expect(store.open('me')).toMatchObject({equipped,purchased:[],repaired:[]});
});
it('keeps a purchase made in another tab',()=>{
 const {store,create}=fixture(),other=create();
 other.open('me');
 store.buy('me','racket-d');
 other.buy('me','shirt-preview');
 expect(new Set(create().open('me').purchased)).toEqual(new Set(['racket-d','shirt-preview']));
});
