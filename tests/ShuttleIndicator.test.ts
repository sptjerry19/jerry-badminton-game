import {expect,it} from 'vitest';
import {Scene,Vector3} from 'three';
import {ImpactMarker} from '../src/fx/ImpactMarker';
import {offscreenArrow} from '../src/fx/ShuttleIndicator';
it('places arrows on the safe border and flips an object behind the camera',()=>{
 expect(offscreenArrow(new Vector3(.5,.2,0),false).visible).toBe(false);
 expect(offscreenArrow(new Vector3(3,0,0),false)).toEqual({visible:true,x:.92,y:0,angle:0});
 const a=offscreenArrow(new Vector3(.2,.1,0),true);expect(a.visible).toBe(true);expect(a.x).toBeCloseTo(-.92);expect(a.y).toBeCloseTo(-.46);
});

it('shows the configured receive radius only on the requested marker update',()=>{
 const marker = new ImpactMarker(new Scene(), 0xffe26d, true);
 const landing = new Vector3(1,0,2);
 marker.update(landing,.96);
 expect(marker.group.scale.x).toBeCloseTo(3);
 expect(marker.group.scale.z).toBeCloseTo(3);
 expect(marker.group.position.toArray()).toEqual([1,.022,2]);
 marker.update(landing);
 expect(marker.group.scale.x).toBe(1);
 marker.update(null);
 expect(marker.group.visible).toBe(false);
});
