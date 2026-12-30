/// <reference types="vite/client" />
import Phaser from 'phaser'
import {version} from './package.json'
const el=(id:string)=>document.getElementById(id)!
el('version').textContent='v'+version
const status=el('status')
if(import.meta.env.PROD && 'serviceWorker' in navigator){
  const sw=navigator.serviceWorker
  let controlled=!!sw.controller
  sw.addEventListener('controllerchange',()=>{
    if(controlled) location.reload()
    controlled=true
  })
  sw.register('./sw.js',{updateViaCache:'none'}).then(async reg=>{
    await sw.ready
    status.textContent='Sẵn sàng offline'
    const check=async()=>{
      status.textContent='Đang kiểm tra…'
      try{
        await reg.update()
        status.textContent=reg.installing?'Đang tải…':'Đã kiểm tra'
      }catch{status.textContent='Kiểm tra kết nối'}
    }
    el('update').onclick=check
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) void check()})
  }).catch(()=>status.textContent='Chưa bật offline')
}else el('update').onclick=()=>location.reload()
const trees=[[96,78],[137,63],[249,65],[286,101],[225,141],[116,134]]
const key='dao-mam:wood:v1'
let mask=0,wood=0
try{mask=Number(localStorage.getItem(key))&63;wood=trees.filter((_,i)=>mask&(1<<i)).length}catch{}
function hud(){
  el('wood').textContent='Gỗ '+wood+'/6'
  if(wood===6)el('hint').textContent='Đã gom đủ gỗ! Chạm bãi cỏ để trồng lại.'
}
class Island extends Phaser.Scene{
  hero!:Phaser.GameObjects.Graphics
  waves!:Phaser.GameObjects.Graphics
  target=new Phaser.Math.Vector2(192,104)
  selected=-1
  objects:Phaser.GameObjects.Graphics[]=[]
  create(){
    hud()
    const g=this.add.graphics()
    let seed=3
    const rand=()=> (seed=seed*16807%2147483647)/2147483647
    for(let y=0;y<200;y+=4) for(let x=0;x<384;x+=4){
      const d=Math.hypot((x-192)/146,(y-100)/80)+Math.sin(x*.12+y*.07)*.025+Math.cos(y*.17)*.02
      const c=d>1.16?0x137d99:d>1.05?0x1fb1b1:d>1?0xadf3d8:d>.91?0xffdf96:d>.87?0xe5b86d:d>.82?0x8eae4e:0x9acf62
      g.fillStyle(c).fillRect(x,y,4,4)
      if(d<.8&&rand()<.13)g.fillStyle(rand()<.1?0xfff7c6:0x79b952).fillRect(x,y,2,2).fillRect(x+2,y-2,1,2)
    }
    this.waves=this.add.graphics()
    this.objects=trees.map(([x,y],i)=>{
      const t=this.add.graphics().setPosition(x,y).setDepth(y).setVisible(!(mask&(1<<i)))
      t.fillStyle(0x689c49).fillEllipse(0,0,29,8)
      t.fillStyle(0x724333).fillRect(-4,-18,8,18).fillStyle(0xbb7040).fillRect(-2,-17,3,16)
      for(const [a,b] of [[-7,-19],[7,-19],[0,-28]]){
        t.fillStyle(0x15553e).fillRect(a-9,b-6,18,15).fillRect(a-11,b-3,22,9)
        t.fillStyle(0x258552).fillRect(a-8,b-8,16,13).fillStyle(0x55b74e).fillRect(a-7,b-8,12,6)
        t.fillStyle(0xaad950).fillRect(a-5,b-9,7,3)
      }
      return t
    })
    this.hero=this.add.graphics().setPosition(192,104)
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
      this.selected=trees.findIndex(([x,y],i)=>this.objects[i].visible&&Math.abs(x-p.x)<20&&p.y>y-40&&p.y<y+6)
      if(this.selected>=0){
        const [x,y]=trees[this.selected];this.target.set(x,y+6)
      }else{
        const dx=p.x-192,dy=p.y-100,d=Math.max(1,Math.hypot(dx/123,dy/66))
        this.target.set(192+dx/d,100+dy/d)
        if(wood===6&&d===1){this.objects.forEach(o=>o.setVisible(true));this.save(0);el('hint').textContent='Chạm cây để lấy gỗ'}
      }
    })
  }
  save(n:number){
    wood=n;hud()
    mask=this.objects.reduce((bits,t,i)=>t.visible?bits:bits|(1<<i),0)
    try{localStorage.setItem(key,String(mask))}catch{el('hint').textContent='Không lưu được trên máy'}
  }
  update(time:number,dt:number){
    const h=this.hero,v=this.target.clone().subtract(h),dist=v.length()
    if(dist>0){
      v.setLength(Math.min(dist,dt*.09))
      h.setPosition(h.x+v.x,h.y+v.y)
    }
    if(dist<1&&this.selected>=0){
      this.objects[this.selected].setVisible(false)
      this.selected=-1;this.save(wood+1)
    }
    const step=dist>1?Math.round(Math.sin(time/60)*2):0
    h.clear().setDepth(h.y+1).fillStyle(0x537944).fillEllipse(0,0,17,5)
    h.fillStyle(0x243648).fillRect(-5,-6+step,4,7).fillRect(1,-6-step,4,7)
    h.fillStyle(0xad4033).fillRect(-6,-13,12,9).fillStyle(0xff7653).fillRect(-4,-13,7,8)
    h.fillStyle(0x48323a).fillRect(-7,-24,14,13).fillStyle(0xffcb86).fillRect(-5,-20,10,8)
    h.fillStyle(0x283240).fillRect(-4,-18,2,3).fillRect(2,-18,2,3)
    h.fillStyle(0xb85b34).fillRect(-10,-23,20,3).fillStyle(0xffcf54).fillRect(-7,-28,14,6).fillRect(-10,-24,20,2)
    this.waves.clear().fillStyle(0xc6fff1,.55)
    for(let i=0;i<46;i++){
      const x=i*113%376,y=i*43%198
      if(Math.hypot((x-192)/146,(y-100)/80)>1.17)this.waves.fillRect(x+Math.round(Math.sin(i+time/680)*4),y,7,1)
    }
  }
}
new Phaser.Game({type:Phaser.CANVAS,backgroundColor:'#137d99',width:384,height:200,parent:'play',pixelArt:true,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:Island})
