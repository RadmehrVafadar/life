// Rows of LEDs, read from left to right. Bake the masks into the shader to
// avoid a texture unit or a changing canvas upload on the headset.
const walk = [
  '       ####     ',
  '      ######    ',
  '      ######    ',
  '       ####     ',
  '        ##      ',
  '      #####     ',
  '    #######     ',
  '  ### #####     ',
  '  ##  ######    ',
  '  ##  #######   ',
  '  ##  ####  ##  ',
  '     ####   ### ',
  '     #####      ',
  '     ## ###     ',
  '    ###  ##     ',
  '    ##   ###    ',
  '   ###    ##    ',
  '  ###     ##    ',
  '  ##      ###   ',
  ' ###       ###  ',
]
const stop = [
  '        ##      ',
  '     ## ##      ',
  '     ## ## ##   ',
  '  ## ## ## ##   ',
  '  ## ## ## ##   ',
  '  ## ## ## ##   ',
  '  ## ## ## ##   ',
  '  ## ## ## ##   ',
  '  ###########  #',
  '  ########### ##',
  '  ##############',
  '  ############# ',
  '  ############  ',
  '  ############  ',
  '  ###########   ',
  '  ##########    ',
  '   #########    ',
  '    #######     ',
  '    #######     ',
  '    #######     ',
]
const bicycle = [
  '                ',
  '                ',
  '                ',
  '          ###   ',
  '   ###   ##     ',
  '    #    ##     ',
  '    #######     ',
  '   ##   #  #    ',
  '  ###  ## ###   ',
  ' # # # # #  ##  ',
  '# #   ## #  # # ',
  '# ###### #    # ',
  '#     #  #    # ',
  ' #   #    #  #  ',
  '  ###      ##   ',
  '                ',
]
const mask = (art: string[]) =>
  art.map((row) => Number.parseInt(row.replaceAll(' ', '0').replaceAll('#', '1'), 2)).join(',')
export const crossingGLSL = `
const int walking[20]=int[20](${mask(walk)});
const int waiting[20]=int[20](${mask(stop)});
const int segments[7]=int[7](63,6,91,79,102,109,125);
const int bicycles[16]=int[16](${mask(bicycle)});
float cycleLED(vec2 uv){
 vec2 grid=vec2(uv.x,1.-uv.y)*16.;
 ivec2 pixel=clamp(ivec2(grid),ivec2(0),ivec2(15));
 float mask=float((bicycles[pixel.y]>>(15-pixel.x))&1);
 float size=max(fwidth(grid.x),fwidth(grid.y));
 float lens=1.-smoothstep(.40,.48,length(uv-.5));
 return mix(mask,.54*lens,smoothstep(.75,2.15,size));
}
vec3 crossingLED(vec2 uv,float t,bool timer){
 vec2 grid=vec2(uv.x,1.-uv.y)*vec2(16.,20.);
 ivec2 pixel=clamp(ivec2(floor(grid)),ivec2(0),ivec2(15,19));
 float radius=length(fract(grid)-.5);
 float footprint=max(fwidth(grid.x),fwidth(grid.y));
 float diode=mix(1.-smoothstep(.29,.49,radius),.73,smoothstep(.21,1.01,footprint));
 vec3 orange=vec3(1.,.132,.01);
 vec3 color=vec3(0.);
 if(timer&&t>=12.&&t<18.){
   ivec2 p=abs(pixel-ivec2(8,10));
   int k=-1;
   if(p.x<=4 && pixel.y<4)k=0;
   else if(p.x<=4 && pixel.y>16)k=3;
   else if(p.x<=4 && p.y<=1)k=6;
   else if(abs(p.x-5)<=1&&p.y<=6)k=pixel.x>8?(pixel.y>10?2:1):(pixel.y>10?4:5);
   int flags=segments[clamp(int(ceil(18.-t)),1,6)];
   if(k>=0&&((flags>>max(0,k))&1)==1)color=orange;
 }else if(!timer&&!(t>=12.&&t<18.&&fract(t*1.2)<.46)){
   int row=t<12.?walking[pixel.y]:waiting[pixel.y];
   color=float((row>>(15-pixel.x))&1)*(t<12.?vec3(.94,1.,.976):orange);
 }
 return color*diode;
}
`
