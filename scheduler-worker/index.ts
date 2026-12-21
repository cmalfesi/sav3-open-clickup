export type SchedulerEnvironment={TARGET_ORIGIN:string;SAV3_JOB_SECRET:string};
/** Standalone Cloudflare Worker. No workspace content or persistent credentials in source. */
export async function invokeScheduler(env:SchedulerEnvironment,send:typeof fetch=fetch){
 const target=new URL(env.TARGET_ORIGIN);
 if(target.protocol!=='https:'||target.username||target.password||target.pathname!=='/'||target.search||target.hash)throw Error('Configure an HTTPS origin, without a path or credentials.');
 if(!env.SAV3_JOB_SECRET||env.SAV3_JOB_SECRET.length<32)throw Error('Configure the scheduler secret.');
 const response=await send(new URL('/api/jobs/run',target),{method:'POST',headers:{Authorization:'Bearer '+env.SAV3_JOB_SECRET,'Content-Type':'application/json'},body:'{}',redirect:'error',signal:AbortSignal.timeout(50000)});
 await response.body?.cancel();if(!response.ok)throw Error('Scheduler endpoint returned HTTP '+response.status);
}
const schedulerWorker={
 fetch(){return new Response('Not found',{status:404});},
 async scheduled(_event:ScheduledController,env:SchedulerEnvironment,ctx:ExecutionContext){ctx.waitUntil(invokeScheduler(env));}
};

export default schedulerWorker;
