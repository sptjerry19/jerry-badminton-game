/** The slots every saved outfit has, and the only ones that the old records at Jbam hold. New slots go into `wardrobeSlots`, never in here. */
export const clothingSlots=['racket','shoes','pants','shirt'] as const;
/** Slots that are played around the figure instead of worn. */
export const effectSlots=['trail','smash','celebration'] as const;
/** Visual-only equipment slots. Inventory does not provide physics attributes. Those after the clothing may be missing in outfits saved before. */
export const wardrobeSlots=[...clothingSlots,'wristband','headband','socks',...effectSlots] as const;
export type WardrobeSlot=(typeof wardrobeSlots)[number];
export type Outfit=Readonly<Record<WardrobeSlot,string>>;
export interface WardrobeItem {
 readonly id:string;
 readonly slot:WardrobeSlot;
 readonly name:string;
 readonly description:string;
 readonly swatch:string;
 /** Free for everybody. Any other item has a price. */
 readonly owned:boolean;
 readonly price?:number;
 /** No longer sold or free: only who bought it may still wear it. Retire an item instead of removing it. */
 readonly retired?:true;
 readonly dye?:number;
 /** An effect: of a trail the colour at the shuttle and the one it fades to, else those of the particles. Without them the slot is empty. */
 readonly colors?:readonly number[];
 readonly visibleHeadScale?:number;
}
export const wardrobeLabels:Readonly<Record<WardrobeSlot,string>>={
 racket:'Vợt',shoes:'Giày',pants:'Quần',shirt:'Áo',
 wristband:'Băng tay',headband:'Băng đầu',socks:'Tất',trail:'Vệt cầu',smash:'Cú đập',celebration:'Ăn mừng',
};

/** Starter wardrobe; every character shares the body meshes of athlete.glb. */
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
 // Trial prices, below the clothes for what is small.
 {id:'wristband-a',slot:'wristband',name:'Băng tay A · Sân nhà',description:'Băng tay xanh đậm có sẵn.',swatch:'#1b2a55',owned:true},
 {id:'wristband-b',slot:'wristband',name:'Băng tay Đỏ',description:'Đỏ, viền trắng',swatch:'#ef3340',owned:false,dye:0xe8202e,price:300},
 {id:'wristband-c',slot:'wristband',name:'Băng tay Chanh',description:'Vàng chanh, viền trắng',swatch:'#c8f23c',owned:false,dye:0xb4e61e,price:350},
 {id:'headband-a',slot:'headband',name:'Băng đầu A · Không đeo thêm',description:'Giữ kiểu đầu của nhân vật.',swatch:'#6d86a8',owned:true},
 {id:'headband-b',slot:'headband',name:'Băng đầu Đỏ',description:'Đỏ rực',swatch:'#ef3340',owned:false,dye:0xe8202e,price:400},
 {id:'headband-c',slot:'headband',name:'Băng đầu Vàng',description:'Vàng nắng',swatch:'#ffc62e',owned:false,dye:0xffb400,price:450},
 {id:'socks-a',slot:'socks',name:'Tất A · Trắng',description:'Tất trắng có sẵn.',swatch:'#eef5fc',owned:true},
 {id:'socks-b',slot:'socks',name:'Tất Đỏ',description:'Đỏ, sọc đậm',swatch:'#ef3340',owned:false,dye:0xe8202e,price:300},
 {id:'socks-c',slot:'socks',name:'Tất Xanh Lá',description:'Xanh lá, sọc đậm',swatch:'#31c96b',owned:false,dye:0x1fbf5c,price:350},
 {id:'trail-a',slot:'trail',name:'Vệt cầu A · Tiêu chuẩn',description:'Màu theo loại cú đánh.',swatch:'#ffffff',owned:true},
 {id:'trail-b',slot:'trail',name:'Vệt Băng',description:'Xanh băng',swatch:'#6fe3ff',owned:false,colors:[0xbff6ff,0x1478ff],price:700},
 {id:'trail-c',slot:'trail',name:'Vệt Hoàng Hôn',description:'Vàng sang tím',swatch:'#ff9b3d',owned:false,colors:[0xffd24a,0xd016c8],price:900},
 {id:'smash-a',slot:'smash',name:'Cú đập A · Tiêu chuẩn',description:'Tia chạm vợt có sẵn.',swatch:'#ff9a55',owned:true},
 {id:'smash-b',slot:'smash',name:'Đập Lửa',description:'Tia lửa đỏ cam',swatch:'#ff5a1f',owned:false,colors:[0xffe066,0xff7a1a,0xff2a10],price:800},
 {id:'smash-c',slot:'smash',name:'Đập Sấm',description:'Tia tím xanh',swatch:'#8f6bff',owned:false,colors:[0xffffff,0x59d9ff,0x7a3cff],price:1000},
 {id:'celebration-a',slot:'celebration',name:'Ăn mừng A · Không có',description:'Không có hiệu ứng.',swatch:'#6d86a8',owned:true},
 {id:'celebration-b',slot:'celebration',name:'Pháo Giấy',description:'Giấy nhiều màu',swatch:'#ff5fa2',owned:false,colors:[0xff4d6d,0xffd23f,0x3bceac,0x3a86ff],price:700},
 {id:'celebration-c',slot:'celebration',name:'Mưa Vàng',description:'Hạt vàng óng',swatch:'#ffd23f',owned:false,colors:[0xffe27a,0xffc21a,0xff9d00],price:900},
];
/** Everything there is to wear. The match server bundles this file too, so it must not import three. */
export interface WardrobeCatalog {
 /** Raise it with every change of items, prices or `retired`: the server refuses to sell by another version than its own. */
 readonly version:number;
 /** One free item for each slot. */
 readonly defaults:Outfit;
 readonly items:readonly WardrobeItem[];
}
export const wardrobeCatalog:WardrobeCatalog={version:2,items:wardrobeItems,
 defaults:{racket:'racket-a',shoes:'shoes-a',pants:'pants-a',shirt:'shirt-a',
  wristband:'wristband-a',headband:'headband-a',socks:'socks-a',trail:'trail-a',smash:'smash-a',celebration:'celebration-a'}};
/** Limits of saved outfits, on the device and on the server. */
export const presetLimits={count:8,label:40};

/** Create a fresh default outfit. No profiles share mutable outfit state. */
export function defaultOutfit(catalog=wardrobeCatalog):Outfit{return {...catalog.defaults};}

/** Resolve only an item in the requested slot. */
export function wardrobeItem(slot:WardrobeSlot,id:unknown,catalog=wardrobeCatalog):WardrobeItem|undefined{
 return catalog.items.find(item=>item.slot===slot&&item.id===id);
}
/** Whether somebody who bought `purchased` may wear this item. */
export const wearable=(item:WardrobeItem|undefined,purchased:readonly string[]):boolean=>
 item!==undefined&&(purchased.includes(item.id)||(item.owned&&!item.retired));
/** Whether the item can be bought now. */
export const forSale=(item:WardrobeItem|undefined):item is WardrobeItem&{readonly price:number}=>Boolean(item?.price&&!item.owned&&!item.retired);

/** Repair only missing, invalid or no-longer-owned slots in a saved outfit. A slot it was saved without lost nothing, so `repaired` leaves it out. */
export function repairOutfit(value:unknown,purchased:readonly string[]=[],catalog=wardrobeCatalog):{outfit:Outfit;repaired:WardrobeSlot[]}{
 const source=value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const outfit={...catalog.defaults},repaired:WardrobeSlot[]=[];
 for(const slot of wardrobeSlots){
  const item=wardrobeItem(slot,source[slot],catalog);
  if(item&&wearable(item,purchased))outfit[slot]=item.id;
  else if(source[slot]!==undefined)repaired.push(slot);
 }
 return {outfit,repaired};
}
