import {createHmac} from 'node:crypto';
export async function rpc(name,body,env=process.env,fetcher=fetch){
 if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)throw Object.assign(Error('Room service is not configured.'),{status:503});
 const response=await fetcher(new URL('/rest/v1/rpc/'+name,env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Object.assign(Error('Room service is temporarily unavailable.'),{status:503});return response.json();
}
export async function enforceLimit(event,input,token,env=process.env,fetcher=fetch,voice=false){
 const ip=event.headers?.['x-nf-client-connection-ip']||'unknown';
 const create=input.op==='create',entry=['join','spectate'].includes(input.op);
 const identity=createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY||'').update(ip+'|'+(create||entry?'entry':token||'anonymous')).digest('hex');
 const limit=create?10:entry?30:120,window=create?600:60;
 const ipHash=createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY||'').update(ip).digest('hex');
 const ipAllowed=await rpc('shanghai_check_limit',{p_key:'ip:'+ipHash,p_window:60,p_limit:1200},env,fetcher);
 if(!ipAllowed)throw Object.assign(Error('Too many requests. Wait a moment and try again.'),{status:429});
 const allowed=await rpc('shanghai_check_limit',{p_key:(voice?'voice:':create?'create:':entry?'entry:':'room:')+identity,p_window:window,p_limit:limit},env,fetcher);
 if(!allowed)throw Object.assign(Error('Too many requests. Wait a moment and try again.'),{status:429});
}
