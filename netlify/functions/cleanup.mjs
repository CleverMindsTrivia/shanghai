import {rpc} from '../../server/rate-limit.mjs';
export const config={schedule:'17 * * * *'};
export default async function(){await rpc('shanghai_cleanup',{});return new Response(null,{status:204});}
