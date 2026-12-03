import test from 'node:test';import assert from 'node:assert/strict';
import {studentRecords,studentScores,scoreProgress,fundWeeks} from '../src/studentMetrics.js';
test('learning hours count present lessons, overnight classes and teacher-recorded minutes',()=>{
 const session={id:'s',date:'2026-12-03',startTime:'22:00',endTime:'00:00',registrations:[{studentId:'a',status:'registered',attendance:'present'},{studentId:'b',status:'registered',attendance:'absent'}]};
 assert.equal(studentRecords([session],'a')[0].hours,2);assert.equal(studentRecords([session],'b')[0].hours,0);
 assert.equal(studentRecords([{...session,registrations:[{studentId:'a',status:'registered',attendance:'present',attendedMinutes:90}]}],'a')[0].hours,1.5);
 assert.equal(studentRecords([{...session,registrations:[{studentId:'a',status:'cancelled',attendance:'present'}]}],'a')[0].hours,0);
});
test('progress compares percentages within the same KPI and skips ungraded results',()=>{
 const session=(date,score,maximum)=>({date,lessons:[{title:'ตีเซฟ',kpis:[{name:'เข้าเป้า',maximum,scores:{a:score}}]}]});
 const scores=studentScores([session('2026-12-10',12,20),session('2026-12-03',5,10),session('2026-12-17',null,10)],'a');
 assert.equal(scores.length,2);const [progress]=scoreProgress(scores);assert.equal(progress.first,50);assert.equal(progress.last,60);assert.equal(progress.count,2);
});
test('weekly fund separates tuition from manual deposits and withdrawals using Bangkok dates',()=>{
 const weeks=fundWeeks([{created_at:'2026-12-06T12:00:00Z',kind:'tuition',amount_satang:5000,invoice:{student_id:'a'}},{created_at:'2026-12-06T13:00:00Z',kind:'withdrawal',amount_satang:-1000},{created_at:'2026-12-06T17:30:00Z',kind:'deposit',amount_satang:2000}]);
 assert.equal(weeks.length,2);assert.equal(weeks[0].week,'2026-12-07');assert.equal(weeks[0].inflow,2000);assert.equal(weeks[1].tuition,5000);assert.equal(weeks[1].outflow,1000);assert.equal(weeks[1].students.size,1);
});
