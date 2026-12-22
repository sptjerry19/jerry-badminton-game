/** Visual-only equipment slots. Inventory does not provide physics attributes. */
export const wardrobeSlots=['racket','shoes','pants','shirt'] as const;
export type WardrobeSlot=(typeof wardrobeSlots)[number];
export type Outfit=Readonly<Record<WardrobeSlot,string>>;
export interface WardrobeItem {
 readonly id:string;
 readonly slot:WardrobeSlot;
 readonly name:string;
 readonly description:string;
 readonly swatch:string;
 readonly owned:boolean;
 readonly price?:number;
 readonly dye?:number;
 readonly visibleHeadScale?:number;
}
export const wardrobeLabels:Readonly<Record<WardrobeSlot,string>>={
 racket:'Vợt',shoes:'Giày',pants:'Quần',shirt:'Áo',
};

/** Starter wardrobe for canonical Kai; each part uses genuine meshes from athlete.glb. */
export const wardrobeItems:readonly WardrobeItem[]=[
 {id:'racket-a',slot:'racket',name:'Vợt A · Cổ điển',description:'Mặt vợt tiêu chuẩn theo mẫu Kai.',swatch:'#f08a48',owned:true},
 {id:'racket-b',slot:'racket',name:'Vợt B · Sân đêm',description:'Mặt hiển thị lớn hơn 14%. Tầm đánh không đổi.',swatch:'#93f2bd',owned:true,dye:0x36ca83,visibleHeadScale:1.14},
 {id:'shoes-a',slot:'shoes',name:'Giày A · Sân nhà',description:'Giày trắng viền xanh theo mẫu Kai.',swatch:'#e8f3fc',owned:true},
 {id:'shoes-b',slot:'shoes',name:'Giày B · Chạng vạng',description:'Upper tím với vùng sáng/tối theo chất liệu gốc.',swatch:'#b78afb',owned:true,dye:0x9d70e5},
 {id:'pants-a',slot:'pants',name:'Quần A · Sân nhà',description:'Quần xanh đậm theo mẫu Kai.',swatch:'#28395c',owned:true},
 {id:'pants-b',slot:'pants',name:'Quần B · Đồng nung',description:'Quần đồng nung trên cùng dáng đứng.',swatch:'#b95939',owned:true,dye:0xb85d3c},
 {id:'shirt-a',slot:'shirt',name:'Áo A · Xanh Jerry',description:'Áo và tay áo theo mẫu Kai.',swatch:'#1670d5',owned:true},
 {id:'shirt-b',slot:'shirt',name:'Áo B · Xanh ngọc',description:'Áo xanh ngọc, giữ nguyên bố cục vải và viền.',swatch:'#1bc1a2',owned:true,dye:0x169d8a},
 {id:'shirt-preview',slot:'shirt',name:'Áo Nắng Hè',price:850,description:'Áo vàng',swatch:'#f1b64d',owned:false,dye:0xe3ae42},
 {id:'racket-c',slot:'racket',name:'Vợt Hải Âu',description:'Xanh biển',swatch:'#35bfff',owned:false,dye:0x20acff,price:1200},
 {id:'shoes-c',slot:'shoes',name:'Giày Tím',description:'Tím đậm',swatch:'#8831dc',owned:false,dye:0x7321cb,price:900},
 {id:'pants-c',slot:'pants',name:'Quần Cam',description:'Cam sáng',swatch:'#ff8120',owned:false,dye:0xff7615,price:600},
 {id:'shirt-c',slot:'shirt',name:'Áo Lửa',description:'Đỏ tươi',swatch:'#df1837',owned:false,dye:0xe31223,price:850},
 {id:'racket-d',slot:'racket',name:'Vợt Bạc',description:'Trắng bạc',swatch:'#f0f5ff',owned:false,dye:0xeefaff,price:1400},
];
const defaultTemplate:Outfit={racket:'racket-a',shoes:'shoes-a',pants:'pants-a',shirt:'shirt-a'};

/** Create a fresh default outfit. No profiles share mutable outfit state. */
export function defaultOutfit():Outfit{return {...defaultTemplate};}

/** Resolve only an item in the requested slot. */
export function wardrobeItem(slot:WardrobeSlot,id:unknown):WardrobeItem|undefined{
 return wardrobeItems.find(item=>item.slot===slot&&item.id===id);
}

/** Repair only missing, invalid or no-longer-owned slots in a saved outfit. */
export function repairOutfit(value:unknown,purchased:readonly string[]=[]):{outfit:Outfit;repaired:WardrobeSlot[]}{
 const source=value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const outfit={...defaultTemplate},repaired:WardrobeSlot[]=[];
 for(const slot of wardrobeSlots){
  const item=wardrobeItem(slot,source[slot]);
  if(item&&(item.owned||purchased.includes(item.id)))outfit[slot]=item.id;
  else repaired.push(slot);
 }
 return {outfit,repaired};
}
