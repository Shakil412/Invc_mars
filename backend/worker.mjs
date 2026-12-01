export default { async fetch(request, env) {
 const origin=request.headers.get('Origin');
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':env.ALLOWED_ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin!==env.ALLOWED_ORIGIN)return reply({error:'Forbidden origin'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(!env.STAFF_KEY || env.STAFF_KEY.length<32 || request.headers.get('Authorization')!=='Bearer '+env.STAFF_KEY)return reply({error:'Unauthorized'},401);
 const path=new URL(request.url).pathname;
 if(path==='/auth')return reply({ok:true});
 if(!['/lookup','/save'].includes(path))return reply({error:'Not found'},404);
 try {
 const raw=await request.text(); if(raw.length>10000)return reply({error:'Too large'},413);
 const {phone,address,name}=JSON.parse(raw);
 if(typeof phone!=='string'||!/^01[3-9]\d{8}$/.test(phone))return reply({error:'Invalid phone'},400);
 if(path==='/lookup'){const row=await env.DB.prepare('SELECT name,address FROM customers WHERE phone = ?').bind(phone).first();return reply({name:row?.name??null,address:row?.address??null});}
 if(typeof address!=='string'||!address.trim()||address.length>2000)return reply({error:'Invalid address'},400);
 if(name!==undefined && (typeof name!=='string'||!name.trim()||name.length>300))return reply({error:'Invalid name'},400);
 await env.DB.prepare('INSERT INTO customers(phone,address,name) VALUES (?,?,?) ON CONFLICT(phone) DO UPDATE SET address=excluded.address,name=COALESCE(excluded.name,customers.name)').bind(phone,address.trim(),name?.trim()??null).run();return reply({ok:true});
 } catch {return reply({error:'Request failed'},500);}
}};
