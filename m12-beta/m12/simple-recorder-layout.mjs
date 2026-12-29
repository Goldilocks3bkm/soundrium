// Rearrange the original recorder's actual nodes before mounting its handlers.
// No duplicate controls or state, no change to the recorder or observation API.
export function simplifyEmbeddedRecorder(main,root,doc){
 const sections=[...main.querySelectorAll(':scope > section')];
 const [plan,record,world,history,save,processing]=sections;
 if(sections.length!==6||record.id!=='record')throw Error('Unexpected recorder layout');
 const byId=id=>root.getElementById(id);
 const make=(tag,id,text)=>{const n=doc.createElement(tag);if(id)n.id=id;if(text)n.textContent=text;return n;};
 const detail=(title,...nodes)=>{const d=make('details');d.className='simple-details';d.append(make('summary',null,title),...nodes);return d;};
 main.id='simpleRecorder';
 const planAdvanced=plan.querySelector('details'),planEstimate=byId('plan');
 planAdvanced.querySelector('summary').textContent='詳しい録音設定';
 planAdvanced.append(planEstimate,byId('autoGrow').parentElement);
 const explanatory=plan.querySelector('.duration-plan .note');explanatory.textContent='1秒につき1個の予定。実際の観測尺度は音と端末に合わせて自動調整します。';
 main.querySelector('.notice').textContent='音を録ると、自動で世界が育ちます。';
 const warning=make('p','basicPlanWarning');warning.className='simple-warning';plan.insertBefore(warning,planAdvanced.parentElement.nextSibling);
 const actions=make('div');actions.className='simple-actions';actions.append(byId('prepare'),byId('start'),byId('unprepare'),byId('stop'));record.insertBefore(actions,record.querySelector('.grid'));
 byId('start').textContent='マイクを開始';
 byId('received').parentElement.firstChild.textContent='録音時間 ';
 byId('official').parentElement.firstChild.textContent='世界 ';
 const recordWarning=make('p','basicCaptureWarning');recordWarning.className='simple-warning';record.append(recordWarning);
 const safety=plan.querySelector(':scope > p.note');if(safety&&safety!==planEstimate){safety.textContent='録音中は画面を開いたままにしてね。離れると安全に停止します。';record.append(safety);}
 const technical=detail('録音の詳細観測',byId('captureNote'),byId('compactPanel'));
 record.append(byId('liveWorldStatus'),byId('message'),byId('progress'));
 // Everything else remains accessible, but no advanced item takes space until expanded.
 main.append(detail('詳細観測・表示の設定',technical,world,processing),detail('録音履歴・原音の保存',history,save));
 return main;
}
