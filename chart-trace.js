'use strict';
(function(root){
 // Integer coordinates in [0,10000]. The entry is an actual vertex of the
 // polyline, even where Pocket covers the price with its marker or stake tag.
 const unit=n=>Number.isInteger(n)&&n>=0&&n<=10000;
 function validate(chart){
  const invalid=()=>{throw Error('Не удалось прочитать данные графика. Загрузи скриншот заново.');};
  if(!chart||!['long','short'].includes(chart.direction)||!Array.isArray(chart.points)||chart.points.length<3||chart.points.length>320)invalid();
  const {points,direction,entry,end,aspect}=chart;
  let previous=-1;
  for(const p of points){
   if(!Array.isArray(p)||p.length!==2||!p.every(unit)||p[0]<=previous)invalid();
   previous=p[0];
  }
  if(points[0][0]!==0||previous!==10000||!Number.isInteger(entry)||entry<0||entry>=points.length-1||!unit(end)||end<=points[entry][0]||!unit(aspect)||!aspect)invalid();
  return {direction,entry,end,aspect,points:points.map(([x,y])=>[x,y])};
 }
 function simplify(points,tolerance){
  const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
  while(stack.length){
   const [first,last]=stack.pop(),[x,y]=points[first],dx=points[last][0]-x,dy=points[last][1]-y;
   let max=tolerance*Math.hypot(dx,dy),index=-1;
   for(let i=first+1;i<last;i++){
    const distance=Math.abs(dx*(points[i][1]-y)-dy*(points[i][0]-x));
    if(distance>max){max=distance;index=i;}
   }
   if(index!==-1){keep.add(index);stack.push([first,index],[index,last]);}
  }
  return points.filter((_,i)=>keep.has(i));
 }
 function trace({width:w,height:h,data}){
  if(w<64||h<24||w>1800||h>1800||data.length!==4*w*h)throw Error('Выдели на скриншоте график целиком вместе с точкой входа.');
  const colors=new Int8Array(w*h),blue=new Uint8Array(w*h);
  for(let i=0;i<colors.length;i++){
   const j=i*4,r=data[j],g=data[j+1],b=data[j+2];
   if(data[j+3]<120)continue;
   if(g>92&&g-r>38&&g-b>32)colors[i]=1;
   else if(r>118&&r-g>60&&r-b>55)colors[i]=-1;
   else if(b>=90&&b-r>=42&&g-r>=14&&b-g>=14&&b-g<106)blue[i]=b-r;
  }
  // Score continuous red/green runs, allowing for antialiasing and the
  // intersections between the price and the horizontal entry level.
  const levels=[],gap=Math.max(2,Math.round(w*.009)),minimum=Math.max(38,w*.22);
  for(let y=0;y<h;y++){
   let start=-1,last=-1,side=0,count=0;
   function finish(){if(last-start>=minimum&&count>(last-start)*.78)levels.push({start,last,side,y,count});}
   for(let x=0;x<w;x++){
    const c=colors[y*w+x];if(!c)continue;
    if(c!==side||x-last>gap+1){finish();side=c;start=x;count=0;}
    last=x;count++;
   }
   finish();
  }
  levels.sort((a,b)=>b.count-a.count);
  if(!levels.length)throw Error('Не вижу красный или зелёный уровень входа. Вырежи график вместе с цветной точкой и линией.');
  const best=levels[0],span=best.last-best.start;
  const rows=levels.filter(l=>l.side===best.side&&Math.abs(l.y-best.y)<Math.max(3,span*.025)&&l.count>best.count*.8);
  const ey=rows.reduce((sum,l)=>sum+l.y,0)/rows.length,thickness=rows.length;
  if(thickness>Math.max(5,span*.035))throw Error('Выдели только график с тонкой линией входа.');
  if(levels.some(l=>l.count>best.count*.65&&Math.abs(l.y-ey)>span*.06))throw Error('Вижу несколько уровней. Вырежи один график и вставь его ещё раз.');
  // The left cap is a filled dot. Find its centre from short rows above
  // and below the long run; a thin line without a dot is not an entry.
  const centers=[],radius=Math.max(4,Math.round(span*.028));
  for(let y=Math.max(0,Math.floor(ey-radius));y<=Math.min(h-1,ey+radius);y++){
   if(Math.abs(y-ey)<=thickness/2)continue;
   let l=-1,r=-1;
   for(let x=Math.max(0,best.start-radius);x<=Math.min(w-1,best.start+radius*2);x++){
    if(colors[y*w+x]!==best.side)continue;
    if(l<0)l=x;r=x;
   }
   if(l>=0&&r-l<radius*1.6&&Math.abs((l+r)/2-best.start)<radius)centers.push((l+r)/2);
  }
  if(!centers.length)throw Error('Не вижу точку входа. Оставь на скрине начало цветной линии.');
  centers.sort((a,b)=>a-b);
  const ex=Math.round(centers[Math.floor(centers.length/2)]);
  const top=Math.max(0,Math.floor(ey-.62*span)),bottom=Math.min(h-1,Math.ceil(ey+.62*span));
  function follow(sign,limit){
   const result=[[ex,ey]];
   let px=ex,py=ey;
   for(let x=ex+sign;sign*(limit-x)>=0;x+=sign){
    const dx=Math.abs(x-px);
    if(dx>Math.max(6,span*(Math.abs(px-ex)<span*.16 ? .145 : .052)))break;
    if(Math.abs(x-ex)<=Math.max(2,span*.012))continue;
    let bestScore=Infinity,next=null;
    for(let y=top;y<=bottom;y++){
     if(!blue[y*w+x])continue;
     const start=y;let weighted=0,mass=0,peak=0;
     while(y<=bottom&&blue[y*w+x]){
      const weight=blue[y*w+x];weighted+=y*weight;mass+=weight;peak=Math.max(peak,weight);y++;
     }
     if(y-start>span*.16)continue;
     const center=weighted/mass,distance=Math.abs(center-py);
     if(distance>Math.max(6,span*.025)+dx*3.4)continue;
     const score=distance+Math.max(0,65-peak)*.15;
     if(score<bestScore){next=center;bestScore=score;}
    }
    if(next!==null){result.push([x,next]);px=x;py=next;}
   }
   return result;
  }
  const left=follow(-1,Math.max(0,Math.ceil(ex-span*.42))).reverse(),right=follow(1,Math.min(w-1,Math.floor(best.last+span*.18)));
  if(right.length<span*.58||right.at(-1)[0]<best.last-span*.065)throw Error('Не удалось проследить синюю линию. Попробуй более чёткий скрин одного графика.');
  const all=left.concat(right.slice(1)),ys=all.map(p=>p[1]),min=Math.min(...ys),range=Math.max(...ys)-min;
  const start=all[0][0],width=all.at(-1)[0]-start;
  if(range<Math.max(3,width*.009))throw Error('На скриншоте не видно изгибов графика.');
  let tolerance=Math.max(.68,width*.0016),a,b;
  do{a=simplify(left,tolerance);b=simplify(right,tolerance);tolerance*=1.35;}while(a.length+b.length-1>320);
  const xUnit=x=>Math.round((x-start)*10000/width);
  const points=a.concat(b.slice(1)).map(([x,y])=>[xUnit(x),Math.round((y-min)*10000/range)]);
  return validate({direction:best.side===1?'long':'short',entry:a.length-1,end:Math.min(10000,xUnit(best.last)),aspect:Math.min(10000,Math.round(range*10000/width)),points});
 }
 const api={trace,validate};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartTrace=api;
})(globalThis);
