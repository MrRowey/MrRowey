import { readFile, writeFile } from 'node:fs/promises';
const owner='MrRowey';
const token=process.env.GITHUB_TOKEN;
const headers={Accept:'application/vnd.github+json','User-Agent':'profile-updater',...(token?{Authorization:'Bearer '+token}:{})};
async function api(path,optional=false){
 const r=await fetch('https://api.github.com'+path,{headers});
 if(optional&&r.status===404)return null;
 if(!r.ok)throw Error(path+' '+r.status);
 return r.json();
}
const clean=s=>String(s).replace(/[<>&|\[\]\\\r\n]/g,' ').slice(0,120);
let md=await readFile('README.md','utf8');
function replace(key,body){
 const start='<!-- '+key+':start -->',end='<!-- '+key+':end -->';
 const a=md.indexOf(start),b=md.indexOf(end);
 if(a<0||b<a)throw Error('Missing marker '+key);
 md=md.slice(0,a+start.length)+'\n'+body+'\n'+md.slice(b);
}
const projects=[['family-rewards','In development'],['MeetingBuddy','Development ongoing'],['StoryBot','Early development']];
for(const [repo,fallback] of projects){
 const release=await api('/repos/'+owner+'/'+repo+'/releases/latest',true);
 replace('release:'+repo,'**Status:** '+(release?'Latest stable release: ['+clean(release.tag_name)+']('+release.html_url+')':fallback+' — no stable release published'));
}
let repos=[];
for(let page=1;page<=20;page++){
 const batch=await api('/users/'+owner+'/repos?type=owner&per_page=100&page='+page);
 repos.push(...batch.filter(r=>!r.private));
 if(batch.length<100)break;
 if(page===20)throw Error('Repository pagination limit reached');
}
const stars=repos.reduce((sum,r)=>sum+r.stargazers_count,0);
let metrics='| Public repositories | Stars across public repositories |\n| ---: | ---: |\n| '+repos.length+' | '+stars+' |';
if(token){
 const q=await fetch('https://api.github.com/graphql',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({query:'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions} restrictedContributionsCount}}}',variables:{login:owner}})});
 const result=await q.json();
 const cc=result.data?.user?.contributionsCollection;
 if(q.ok&&cc&&!result.errors) metrics+='\n\n**Public contributions (past year):** '+Math.max(0,cc.contributionCalendar.totalContributions-cc.restrictedContributionsCount);
}
replace('metrics',metrics);
const events=await api('/users/'+owner+'/events/public?per_page=30');
const allowed=new Set(['PushEvent','PullRequestEvent','IssuesEvent','ReleaseEvent','CreateEvent']);
const lines=events.filter(e=>e.public&&allowed.has(e.type)&&/^[\w.-]+\/[\w.-]+$/.test(e.repo.name)).slice(0,5).map(e=>'- '+e.created_at.slice(0,10)+' · '+clean(e.type.replace(/Event$/,'').replace(/([a-z])([A-Z])/g,'$1 $2'))+' · ['+e.repo.name+'](https://github.com/'+e.repo.name+')');
replace('activity',lines.join('\n')||'No recent public activity returned.');
await writeFile('README.md',md);
