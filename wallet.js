'use strict';
const el=id=>document.getElementById(id), target='0xecd7c8f24f01ba3a4ec531ee84d731043da8bb09';
const api=new ethers.utils.Interface(polymatrixabi.abi), fee=ethers.utils.parseEther('1');
el('contract').href='https://polygonscan.com/address/'+target;
el('ref').value=new URLSearchParams(location.search).get('ref')||'';
el('deep').href='https://link.trustwallet.com/open_url?coin_id=966&url='+encodeURIComponent(location.href);
let trust,provider,user,epoch=0;
window.addEventListener('eip6963:announceProvider',({detail:d})=>{
 if(/^(com\.trustwallet|com\.trustwallet\.app)$/i.test(d.info.rdns))trust=d.provider;
});
window.dispatchEvent(new Event('eip6963:requestProvider'));
function show(id){
 for(const name of ['login','reg','dash'])el(name).hidden=name!==id;
 el('step').textContent={login:'ACCOUNT ACCESS',reg:'NEW MEMBER',dash:'MEMBER ACCOUNT'}[id];
 el('out').hidden=id==='login';
}
function reset(){
 epoch++;provider=undefined;user='';
 for(const id of ['msg','address','cards'])el(id).textContent='';
 el('invite').value='';el('tx').hidden=true;show('login');
}
el('out').onclick=reset;
const say=s=>el('msg').textContent=s;
function action(id,fn){
 const btn=el(id);
 btn.onclick=async()=>{
 const n=epoch;btn.disabled=true;
 try{await fn(n)}catch(e){if(n===epoch)say(e.code==4001?'Request cancelled. Try again.':e.message||'Wallet request failed.')}
 finally{btn.disabled=false}
 };
}
function check(n){if(n!==epoch)throw Error('Session changed')}
async function rpc(n,method,...params){
 check(n);const result=await provider.request({method,params});check(n);return result;
}
async function read(n,name,...args){
 const data=api.encodeFunctionData(name,args);
 return api.decodeFunctionResult(name,await rpc(n,'eth_call',{to:target,data},'latest'));
}
async function verify(n){
 if(Number(await rpc(n,'eth_chainId'))!==137||(await rpc(n,'eth_accounts'))[0]?.toLowerCase()!==user.toLowerCase())throw Error('Reconnect the same account on Polygon.');
}
async function load(n){
 await verify(n);
 const record=await read(n,'users',user);
 check(n);el('address').textContent='Wallet · '+user;
 if(record.id.isZero()){show('reg');say('');return}
 show('dash');el('cards').replaceChildren();
 function card(label,value){
 check(n);const box=document.createElement('article'),b=document.createElement('b');
 box.textContent=label;b.textContent=value;box.append(b);el('cards').append(box);
 }
 card('Member ID',record.id.toString());card('Partners',record.partnersCount.toString());
 card('Claimed',ethers.utils.formatEther(record.divsClaimed)+' POL');
 el('invite').value=new URL('.',location.href).href+'?ref='+user;
 say('Loading balances…');
 const [balance,divs,levels]=await Promise.all([rpc(n,'eth_getBalance',user,'latest'),read(n,'viewDivs',user),read(n,'usersHighestLevels',user)]);
 card('Wallet balance',ethers.utils.formatEther(balance)+' POL');card('Available dividends',ethers.utils.formatEther(divs[0])+' POL');card('X3 / X6 levels',levels.join(' / '));say('');
}
async function connect(onlyTrust){
 const eth=window.ethereum;
 const p=onlyTrust?(trust||window.trustwallet?.ethereum||window.trustwallet?.request&&window.trustwallet||eth?.providers?.find(x=>x.isTrust||x.isTrustWallet)||((eth?.isTrust||eth?.isTrustWallet)&&eth)):eth;
 if(!p?.request){el('help').open=true;say('Wallet not detected. Open this page in the wallet browser or enable its extension.');return}
 el('trust').disabled=el('other').disabled=true;
 provider=p;const n=epoch;
 try{
 say('Approve the connection in your wallet.');
 const accounts=await rpc(n,'eth_requestAccounts');
 if(!accounts[0])throw Error('Unlock your wallet and try again.');
 if(Number(await rpc(n,'eth_chainId'))!==137){
 say('Switch to Polygon in your wallet.');
 await rpc(n,'wallet_switchEthereumChain',{chainId:'0x89'});
 }
 check(n);user=ethers.utils.getAddress(accounts[0]);
 say('Checking membership…');
 const clear=()=>{if(n===epoch){reset();say('Wallet changed. Please reconnect.')}};
 for(const event of ['accountsChanged','chainChanged','disconnect'])p.on?.(event,clear);
 await load(n);
 }finally{el('trust').disabled=el('other').disabled=false}
}
action('trust',()=>connect(true));action('other',()=>connect(false));action('refresh',load);
action('copy',async()=>{el('invite').select();await navigator.clipboard.writeText(el('invite').value);say('Referral link copied.')});
action('join',async n=>{
 const raw=el('ref').value.trim();
 if(!ethers.utils.isAddress(raw))throw Error('Enter a valid referrer address.');
 const ref=ethers.utils.getAddress(raw);
 if(ref===user||ref===ethers.constants.AddressZero)throw Error('Choose another registered referrer.');
 await verify(n);
 if((await read(n,'isUserExists',user))[0])return load(n);
 if(!(await read(n,'isUserExists',ref))[0])throw Error('Referrer is not registered.');
 if(!(await read(n,'gameOpen'))[0])throw Error('Registration is closed.');
 const tx={from:user,to:target,value:ethers.utils.hexValue(fee),data:api.encodeFunctionData('registrationExt',[ref])};
 await rpc(n,'eth_estimateGas',tx);
 if(!confirm('Register with '+ref+'? Send 1 POL plus gas to '+target+' on Polygon?')){say('Cancelled.');return}
 await verify(n);
 const hash=await rpc(n,'eth_sendTransaction',tx);
 el('tx').href='https://polygonscan.com/tx/'+hash;el('tx').hidden=false;
 say('Submitted. Waiting for confirmation…');
 for(let i=0;i<60;i++){
 const receipt=await rpc(n,'eth_getTransactionReceipt',hash);
 if(receipt){if(Number(receipt.status)!==1)throw Error('Transaction failed. Check PolygonScan.');return load(n)}
 await new Promise(r=>setTimeout(r,3000));
 }
 say('Confirmation pending. Check PolygonScan before retrying.');
});
