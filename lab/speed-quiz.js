import { cases } from './traffic-cases.js';

const quiz = document.querySelector('#speed-quiz');
const chart = quiz.querySelector('svg');
const result = quiz.querySelector('[role=status]');
const choices = quiz.querySelector('.speed-choices');
const next = quiz.querySelector('.speed-next');
let index = 0;

function line(selector, values, start) {
  const points = values.map((speed, i) => [32 + (start + i) * 30, 134 - speed]);
  chart.querySelector(selector).setAttribute('points', points.map(pair => pair.join(',')).join(' '));
}
function showCase() {
  const item = cases[index];
  quiz.querySelector('.speed-time').textContent = item.time + '（台灣時間）';
  quiz.querySelector('.speed-current').textContent = item.history.at(-1).toFixed(1);
  line('.observed', item.history, 0);
  line('.predicted', [], 11);
  line('.measured', [], 11);
  chart.setAttribute('aria-label', '過去 55 分鐘車速，從 ' + item.history[0] + ' 到 ' + item.history.at(-1) + ' 公里／小時');
  choices.hidden = false;
  next.hidden = true;
  result.textContent = '';
}
choices.addEventListener('click', event => {
  const choice = event.target.closest('button');
  if (!choice) return;
  const item = cases[index];
  const current = item.history.at(-1);
  const actual = item.actual.at(-1), predicted = item.forecast.at(-1);
  const change = actual - current;
  const answer = change > 5 ? '變快' : change < -5 ? '變慢' : '差不多';
  line('.predicted', [current, ...item.forecast], 11);
  line('.measured', [current, ...item.actual], 11);
  chart.setAttribute('aria-label', '未來 5、10、15 分鐘模型預測：' + item.forecast.join('、') + '；實測：' + item.actual.join('、') + ' 公里／小時');
  result.textContent = (choice.textContent === answer ? '猜中了！' : '答案是「' + answer + '」。') +
    '15 分鐘後實測 ' + actual.toFixed(1) + '，模型預測 ' + predicted.toFixed(1) + '，相差 ' + Math.abs(predicted - actual).toFixed(1) + ' km/h。';
  choices.hidden = true;
  next.hidden = false;
  next.focus({preventScroll:true});
});
next.addEventListener('click', () => {
  index = (index + 1) % cases.length;
  showCase();
  choices.querySelector('button').focus({preventScroll:true});
});
showCase();
quiz.hidden = false;
