import { athlete } from '../src/player/Athlete.ts';

// Articulated parts in millimetres. The sleeve cap and shorts overlap their
// respective sockets so the joints remain covered as the player rotates.
export function buildAthlete({part, oval, box, stroke, lathe, rings, band, jacket}) {
  const {sin, cos, PI, sqrt, abs} = Math;
  const skin=0xf4b17c, shadow=0xc97a54, hair=0x142239, highlight=0x263754;
  const navy=0x112443, trim=0x194477, white=0xf4f9ff, orange=0xff822d;
  jacket.color.setHex(0x1675e0);

  part('Head');
  const face=[
    [804,2,2,0,29],[809,28,32,0,26],[823,47,50,0,16],[842,60,64,0,10],
    [866,69,74,0,6],[893,71,76,0,4],[919,69,75,0,1],[945,58,65],[962,31,36],[966,1,1]
  ];
  lathe(skin,face,48).userData.aoStrength=.28;
  function faceZ(x,y){
    const i=face.findIndex(row=>row[0]>=y), a=face[i-1], b=face[i];
    const u=(y-a[0])/(b[0]-a[0]);
    const at=k=>(a[k]||0)*(1-u)+(b[k]||0)*u;
    return at(4)+at(2)*sqrt(Math.max(0,1-(x/at(1))**2));
  }
  for(const s of [-1,1]){
    oval(skin,s*69,862,1,12,18,10,16,-s*.2);
    oval(shadow,s*73,863,8,5,10,4);
    const line=(paint,r,pts)=>stroke(paint,r,pts.map(([x,y])=>[s*x,y,faceZ(x,y)+2.4]));
    const eye=(paint,x0,y0,w,h,d)=>rings(paint,[1,.78,.45,.01],24,(r,t)=>{
      const x=x0+s*w*r*sin(t), y=y0-h*r*cos(t)+(x-x0)*.09;
      return [x*s,y,faceZ(x,y)+d+1-r*r];
    });
    eye(shadow,28,871,18,12,1);
    eye(white,28,872,17,11,1.6);
    eye(navy,26,873,10,11,2.4);
    eye(0x38789b,26,870,8,8,3);
    eye(0x101825,26,874,6,8,3.7);
    eye(white,23-s*2,878,2.8,2.8,4.6);
    line(hair,1.9,[[11,875],[20,882],[33,884],[45,879],[48,880]]);
    line(hair,2.6,[[11,889],[27,894],[38,895],[46,892]]);
    oval(hair,s*65,892,-2,8,27,14,16);
  }
  oval(0xe69865,0,852,76,5,5,5);
  stroke(0x863e31,1.45,[[-12,833],[-4,831],[5,831],[14,834]].map(([x,y])=>[x,y,faceZ(x,y)+1.5]));
  // Curved nape and swept fringe under a two-tone sweatband.
  rings(hair,[[0,.85],[.1,.99],[.55,1.04],[.8,1],[1,.08]],48,([u,r],a)=>{
    const edge=874+45*cos(a);
    return [73*r*sin(a),edge+(977-edge)*u,82*r*cos(a)-9];
  });
  oval(hair,0,938,-7,78,48,86,32);
  for(let i=-3;i<=3;i++){
    const x=i*18, y=961-abs(i)*6;
    rings(i%2?hair:highlight,[[0,.25],[.25,1],[.53,.88],[.8,.5],[1,.02]],16,([t,r],a)=>
      [x+33*t+20*r*sin(a), y-29+66*t-16*t*t+6*cos(i), 43+19*sin(t*PI)-80*t*t+38*r*cos(a)]);
  }
  band(navy,0,917,-3,79,88,29,48);
  band(0x2876c6,0,918,-3,80,89,17,48);
  band(white,0,920,-3,81,90,4,48);
  oval(navy,-6,912,-90,17,12,9);
  for(const s of [-1,1]){
    rings(trim,[[0,8],[.4,10],[.8,9],[1,7]],10,([t,r],a)=>
      [-6+s*23*t+r*sin(a),911-(s===1?31:48)*t+5*sin(PI*t),-89-45*t+3*cos(a)]);
  }

  part('ShortsHip');
  lathe(navy,[[398,1,1],[408,73,51],[437,95,66],[465,94,63],[495,83,57],[504,65,48]],32);
  band(0x0c1930,0,490,0,87,61,22);
  part('Torso');
  lathe(skin,[[746,42,38],[795,32,32],[831,35,36]],24);
  const shirt=[[475,79,53],[480,96,68],[499,95,69],[526,90,64],[563,82,60],
    [592,84,61],[642,99,67],[693,109,74],[735,112,69],[760,103,63],[772,78,55],[783,38,37]];
  lathe(jacket,shirt,40);
  // Wrap diagonal jersey stripes around the waist without floating decals.
  const stripe=(paint,h,width)=>rings(paint,[[0],[.5],[1]],56,([u],a)=>{
    const y=h+39*sin(a)+width*u;
    const j=shirt.findIndex(row=>row[0]>=y), lo=shirt[j-1], hi=shirt[j];
    const f=(y-lo[0])/(hi[0]-lo[0]);
    const rad=k=>lo[k]+f*(hi[k]-lo[k])+1.7;
    return [rad(1)*sin(a),y,rad(2)*cos(a)];
  });
  stripe(orange,535,10);stripe(white,551,16);
  band(white,0,779,0,52,47,11,32);
  band(navy,0,784,0,47,43,7,32);
  for(const s of [-1,1]){
    stroke(white,3,[[s*40,778,21],[s*77,770,16],[s*107,757,11]]);
    stroke(trim,5,[[s*93,496,0],[s*82,564,0],[s*89,609,0],[s*105,678,0]]);
  }
  // Mark on the chest and a varsity seven on the back.
  stroke(white,3,[[36,718,68],[47,712,67],[63,730,59]]);
  stroke(orange,2.5,[[47,706,67],[61,719,60]]);
  box(white,0,715,-74,59,13,5,2);
  box(white,-3,677,-74,15,84,6,2,.48);

  for(const s of [-1,1]){
    const side=s===1?'L':'R';
    part('Arm_'+side);
    const arm=(paint,rows)=>lathe(paint,rows.map(([y,r,x,z])=>[y,r,r,s*x,z]),24);
    // Rounded sockets keep the outside of each hinge closed in deep flexion.
    arm(skin,[[603,24,142,-4],[620,25,139,-3],[665,32,128,0],[709,31,118,1],[740,23,106,0]]);
    oval(skin,s*athlete.elbowX*1000,athlete.elbowY*1000,athlete.elbowZ*1000,24.5,25,24.5,24);
    arm(jacket,[[673,30,126,0],[676,37,126,0],[693,37,121,0],[741,41,105,0],[761,36,101,0],
      [777,25,98,0],[783,10,97,0],[784,1,97,0]]);
    arm(navy,[[673,37,126,0],[683,38,124,0]]);
    arm(white,[[683,38,124,0],[688,38,122,0]]);
    part('Forearm_'+side);
    arm(skin,[[471,16,157,30],[493,20,157,25],[530,22,156,14],[567,28,149,3],
      [585,26,145,-3],[603,24,142,-4]]);
    arm(trim,[[502,23,156,22],[505,25,156,22],[528,26,156,15],[531,23,156,14]]);
    arm(white,[[519,26,156,18],[523,26,156,17]]);
    oval(skin,s*157,480,30,26,31,27,18);
    for(let j=0;j<4;j++)oval(skin,s*(147+j*6),465,50-j*12,14,15,9,12);
    oval(skin,s*143,483,47,13,19,11,14,-s*.54);

    part('Leg_'+side);
    const leg=(paint,rows)=>lathe(paint,rows.map(([y,w,d,x,z=0])=>[y,w,d,s*x,z]),24);
    leg(skin,[[240,32,33,58,6],[251,33,34,57,6],[285,37,40,55,3],[344,45,48,52],[375,46,51,51]]);
    oval(skin,s*athlete.kneeX*1000,athlete.kneeY*1000,athlete.kneeZ*1000,32.5,34,34,24);
    leg(navy,[[313,43,49,54],[315,50,55,54],[330,50,54,54],[402,53,63,50],
      [442,50,64,48],[466,44,55,47],[479,15,20,45]]);
    stroke(0x328beb,5,[[s*103,320,0],[s*102,368,0],[s*101,407,0],[s*94,448,0]]);
    part('Shin_'+side);
    leg(skin,[[49,20,22,62],[106,21,24,62,-3],[164,32,36,61,-7],[191,33,36,60,-6],
      [218,28,31,59,2],[240,32,33,58,6]]);
    leg(white,[[46,23,25,62],[104,24,27,62,-3],[125,28,31,62,-5],[128,25,28,62,-5]]);
    band(trim,s*62,115,-4,27,31,8);band(trim,s*62,102,-3,25,29,4);
    oval(white,s*athlete.ankleX*1000,athlete.ankleY*1000,0,24,24,25,20);
    part('Shoe_'+side);
    // Court shoe with a flared outsole, laced instep and reinforced heel.
    const shoe=(paint,rows)=>lathe(paint,rows.map(([y,w,d,z])=>[y,w,d,s*62,z]),28,.76);
    shoe(navy,[[0,1,1,27],[0,32,65,27],[4,39,73,27],[10,40,75,27],[13,37,73,27]]);
    shoe(white,[[10,40,75,27],[19,40,75,27],[31,38,72,26],[41,36,65,21],[51,35,51,9],
      [69,32,38,-1],[72,25,29,-1],[72,15,19,-1]]);
    shoe(trim,[[44,34,12,-33],[59,34,11,-31],[69,32,10,-30]]);
    for(let i=0;i<3;i++)stroke(trim,2.4,[[s*45,60-6*i,33+14*i],[s*62,62-6*i,36+14*i],[s*79,60-6*i,33+14*i]]);
    stroke(orange,5,[[s*99,29,-6],[s*101,26,19],[s*95,38,50]]);
  }
}
