import {it,expect,vi} from 'vitest';
import {invokeScheduler} from '../scheduler-worker/index';
it('calls only the protected job endpoint with service authorization and no redirects',async()=>{
 const send=vi.fn<typeof fetch>(async()=>new Response(null,{status:200}));await invokeScheduler({TARGET_ORIGIN:'https://app.example.com',SAV3_JOB_SECRET:'x'.repeat(64)},send);
 expect(String(send.mock.calls[0][0])).toBe('https://app.example.com/api/jobs/run');expect(send.mock.calls[0][1]).toMatchObject({method:'POST',redirect:'error',headers:{Authorization:'Bearer '+'x'.repeat(64)}});
});
it('fails closed on invalid configuration and non-success responses',async()=>{
 const send=vi.fn<typeof fetch>(async()=>new Response(null,{status:503}));
 for(const TARGET_ORIGIN of ['http://app.example.com','https://user@host.test','https://app.example.com/path','https://app.example.com?secret=bad'])await expect(invokeScheduler({TARGET_ORIGIN,SAV3_JOB_SECRET:'x'.repeat(64)},send)).rejects.toThrow();expect(send).not.toHaveBeenCalled();
 await expect(invokeScheduler({TARGET_ORIGIN:'https://app.example.com',SAV3_JOB_SECRET:'x'.repeat(64)},send)).rejects.toThrow('503');
});
