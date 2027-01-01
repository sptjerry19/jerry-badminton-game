import type {GearPaint} from './GearPaint';

/** Visual-only equipment slots that every outfit fills. Inventory does not provide physics attributes. */
export const wardrobeSlots=['racket','shoes','pants','shirt'] as const;
/** Slots an outfit may leave out. A missing slot means nothing is worn there, so outfits saved before these existed stay valid. */
export const accessorySlots=['wristband','headband','socks','trail'] as const;
type RequiredSlot=(typeof wardrobeSlots)[number];
export type AccessorySlot=(typeof accessorySlots)[number];
export type WardrobeSlot=RequiredSlot|AccessorySlot;
export type Outfit=Readonly<Record<RequiredSlot,string>&Partial<Record<AccessorySlot,string>>>;
/** Label of the default choice in every accessory slot. */
export const noAccessoryLabel='Không dùng';
export interface WardrobeItem {
 readonly id:string;
 readonly slot:WardrobeSlot;
 readonly name:string;
 readonly description:string;
 readonly swatch:string;
 readonly owned:boolean;
 readonly price?:number;
 /** Colour of a shirt's cloth, or the main colour of an accessory. */
 readonly dye?:number;
 /** A shirt whose cloth runs from this colour at the hem to `dye` at the chest. */
 readonly fade?:number;
 /** Colours of the other areas, after the item's picture in the shop. */
 readonly paint?:GearPaint;
 /** A print drawn on the shirt in place of the two bands. */
 readonly print?:'flame';
 readonly visibleHeadScale?:number;
 /** Second colour of an accessory, beside `dye`. */
 readonly trim?:number;
}
export const wardrobeLabels:Readonly<Record<WardrobeSlot,string>>={
 racket:'Vợt',shoes:'Giày',pants:'Quần',shirt:'Áo',
 wristband:'Băng tay',headband:'Băng đầu',socks:'Tất',trail:'Vệt cầu',
};

/** Starter wardrobe; every character shares the body meshes of athlete.glb. */
export const wardrobeItems:readonly WardrobeItem[]=[
 {id:'racket-a',slot:'racket',name:'Vợt A · Cổ điển',description:'Mặt vợt tiêu chuẩn theo mẫu Kai.',swatch:'#f08a48',owned:true},
 {id:'racket-b',slot:'racket',name:'Vợt B · Sân đêm',description:'Mặt hiển thị lớn hơn 14%. Tầm đánh không đổi.',swatch:'#93f2bd',owned:true,paint:{frame:0x2fd08a,frameInsert:0x1fa56c},visibleHeadScale:1.14},
 {id:'shoes-a',slot:'shoes',name:'Giày A · Sân nhà',description:'Giày trắng viền xanh theo mẫu Kai.',swatch:'#e8f3fc',owned:true},
 {id:'shoes-b',slot:'shoes',name:'Giày B · Chạng vạng',description:'Thân tím nhạt, dây và đế tím.',swatch:'#b78afb',owned:true,paint:{upper:0xe6dcfb,accent:0x9d70e5,heel:0x7a4fd0}},
 {id:'pants-a',slot:'pants',name:'Quần A · Sân nhà',description:'Quần xanh đậm theo mẫu Kai.',swatch:'#28395c',owned:true},
 {id:'pants-b',slot:'pants',name:'Quần B · Đồng nung',description:'Quần đồng nung, sọc trắng hai bên.',swatch:'#b95939',owned:true,paint:{shorts:0xb85d3c,side:0xfff4ea,sideEdge:0x7d3820}},
 {id:'shirt-a',slot:'shirt',name:'Áo A · Xanh Jerry',description:'Áo và tay áo theo mẫu Kai.',swatch:'#1670d5',owned:true},
 {id:'shirt-b',slot:'shirt',name:'Áo B · Xanh ngọc',description:'Áo xanh ngọc, giữ nguyên bố cục vải và viền.',swatch:'#1bc1a2',owned:true,dye:0x169d8a},
 {id:'shirt-preview',slot:'shirt',name:'Áo Nắng Hè',price:850,description:'Áo vàng',swatch:'#f1b64d',owned:false,dye:0xf6c400,fade:0xfffdf6,paint:{print:0xf6c400,printEdge:0xfffbf2}},
 {id:'racket-c',slot:'racket',name:'Vợt Hải Âu',description:'Xanh biển',swatch:'#35bfff',owned:false,paint:{frame:0x18b4ee,frameInsert:0x18b4ee},price:1200},
 {id:'shoes-c',slot:'shoes',name:'Giày Tím',description:'Tím đậm',swatch:'#8831dc',owned:false,paint:{upper:0xf1eafb,accent:0x7321cb,heel:0x7321cb},price:900},
 {id:'pants-c',slot:'pants',name:'Quần Cam',description:'Cam sáng',swatch:'#ff8120',owned:false,paint:{shorts:0xff6a10,side:0xf8f9ff,sideEdge:0xc64400},price:600},
 {id:'shirt-c',slot:'shirt',name:'Áo Lửa',description:'Đỏ tươi',swatch:'#df1837',owned:false,dye:0xe31223,paint:{print:null,printEdge:null},print:'flame',price:850},
 {id:'racket-d',slot:'racket',name:'Vợt Bạc',description:'Trắng bạc',swatch:'#f0f5ff',owned:false,paint:{frame:0xd9dfe8,frameInsert:0xaab3c2},price:1400},
 {id:'wristband-a',slot:'wristband',name:'Băng tay Đỏ',description:'Đôi băng tay đỏ, viền trắng',swatch:'#d81f3f',owned:false,dye:0xd81f3f,trim:0xf8fbff,price:300},
 {id:'headband-a',slot:'headband',name:'Băng đầu Đỏ',description:'Băng thấm mồ hôi đỏ, viền trắng',swatch:'#d81f3f',owned:false,dye:0xd81f3f,trim:0xf8fbff,price:400},
 {id:'socks-a',slot:'socks',name:'Tất cao cổ',description:'Tất trắng cao gần gối, hai sọc đỏ',swatch:'#f8fbff',owned:false,dye:0xf8fbff,trim:0xd81f3f,price:350},
 {id:'trail-a',slot:'trail',name:'Vệt Sao băng',description:'Dải sáng theo cầu sau cú đánh của bạn',swatch:'#ffc21a',owned:false,dye:0xffc21a,trim:0xff2f7d,price:900},
];
const defaultTemplate:Outfit={racket:'racket-a',shoes:'shoes-a',pants:'pants-a',shirt:'shirt-a'};

/** Create a fresh default outfit, without accessories. No profiles share mutable outfit state. */
export function defaultOutfit():Outfit{return {...defaultTemplate};}

/** Resolve only an item in the requested slot. */
export function wardrobeItem(slot:WardrobeSlot,id:unknown):WardrobeItem|undefined{
 return wardrobeItems.find(item=>item.slot===slot&&item.id===id);
}

/** Repair only missing, invalid or no-longer-owned slots in a saved outfit. An accessory that cannot be worn is taken off. */
export function repairOutfit(value:unknown,purchased:readonly string[]=[]):{outfit:Outfit;repaired:WardrobeSlot[]}{
 const source=value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const outfit:{-readonly [K in keyof Outfit]:Outfit[K]}={...defaultTemplate},repaired:WardrobeSlot[]=[];
 for(const slot of [...wardrobeSlots,...accessorySlots]){
  const item=wardrobeItem(slot,source[slot]);
  if(item&&(item.owned||purchased.includes(item.id)))outfit[slot]=item.id;
  else if(slot in defaultTemplate||source[slot]!=null)repaired.push(slot);
 }
 return {outfit,repaired};
}
