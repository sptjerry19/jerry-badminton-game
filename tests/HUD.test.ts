import {expect,it} from 'vitest';
import {formatGrade,formatCall,formatSpeed,formatMiss,timingPrompt} from '../src/ui/HUD';
it('formats timing, calls and speed in Vietnamese',()=>{
 expect(formatGrade('poor',-68)).toBe('SỚM 68ms');expect(formatGrade('poor',74)).toBe('MUỘN 74ms');expect(formatGrade('good',40)).toBe('TỐT');
 expect(formatGrade('perfect',0)).toBe('HOÀN HẢO');expect(formatMiss()).toBe('TRƯỢT');expect(formatSpeed(52)).toBe('187 km/h');
 expect((['in','out','net','body','serveFault','outOfHall'] as const).map(formatCall)).toEqual(['TRONG!','NGOÀI','CHẠM LƯỚI','CHẠM NGƯỜI','GIAO HỎNG','NGOÀI']);
});
it('distinguishes wait, press or release, and late on the timing cue',()=>{
 expect(timingPrompt(.15,'soft')).toBe('Chuẩn bị');
 expect(timingPrompt(.025,'soft')).toBe('Bấm chuột phải');
 expect(timingPrompt(.025,'leftClick')).toBe('Bấm chuột trái');
 expect(timingPrompt(-.03,'power')).toBe('Nhả chuột trái');
 expect(timingPrompt(.025,'rightRelease')).toBe('Nhả chuột phải');
 expect(timingPrompt(-.08,'soft')).toBe('Muộn');
});
