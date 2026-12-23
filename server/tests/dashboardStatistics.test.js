const test = require('node:test');
const assert = require('node:assert/strict');
const {grade, summarize, dayKey} = require('../services/dashboardStatistics');
const now = new Date('2026-12-23T02:00:00Z');
const questions = [{answer:'A',options:['A','B']},{answer:'Y',options:['X','Y']}];
test('grade uses stored answer keys, accepts timeout and rejects invalid answers',()=>{
  assert.deepEqual(grade(questions,['A',null]),{correct:1,total:2,score:50});
  assert.equal(grade(questions,['A','Z']),null);
  assert.equal(grade(questions,['A']),null);
});
test('empty history is not a zero score or fake streak',()=>{
  const s=summarize([],now);
  assert.equal(s.averageScore,null);assert.equal(s.completedQuizzes,0);
  assert.equal(s.studyStreak,0);assert.equal(s.perfectScore,false);
  assert.equal(s.progress.length,7);assert.equal(s.studyData.length,84);
  assert.ok(s.progress.every(d=>d.score===null && d.count===0));
});
test('repeated attempts count separately but only one distinct quiz',()=>{
  const s=summarize([
    {deckId:'1',correct:1,total:2,score:50,finishedAt:'2026-12-22T18:00:00Z'},
    {deckId:'1',correct:2,total:2,score:100,finishedAt:'2026-12-23T01:00:00Z'}
  ],now);
  assert.equal(s.averageScore,75);assert.equal(s.completedQuizzes,1);
  assert.equal(s.totalAttempts,2);assert.equal(s.studyStreak,1);
  assert.equal(s.perfectScore,true);assert.equal(s.progress.at(-1).score,75);
});
test('ICT midnight and yesterday preserve streak until day missed',()=>{
  assert.equal(dayKey('2026-12-22T17:00:00Z'),'2026-12-23');
  const a=[
    {deckId:'1',correct:1,total:2,score:50,finishedAt:'2026-12-21T18:00:00Z'},
    {deckId:'2',correct:0,total:2,score:0,finishedAt:'2026-12-20T18:00:00Z'}
  ];
  const s=summarize(a,now);
  assert.equal(s.studyStreak,2);assert.equal(s.longestStreak,2);
  assert.equal(summarize(a,new Date('2026-12-24T02:00:00Z')).studyStreak,0);
});
