// npm run build 後にリポジトリのルートから HTTP 配信し、ホームのコンソールで
// await import('/test/mobile.js') を実行する。実際の対局画面で待ち欄の有無を比較する。
const frame = document.createElement('iframe');
frame.style.border = '0';
frame.src = '/dist/index.html';
const ready = new Promise(resolve => frame.onload = resolve);
document.body.append(frame);
try {
  await ready;
  const d = frame.contentDocument, $ = s => d.querySelector(s);

  $('#start-1').click();
  for (let i = 0; i < 200 && !$('#hand.go'); i++) {
    $('#acts [data-act=pass]')?.click();
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!$('#hand.go')) throw Error('打牌できる手番にならない');

  d.body.dataset.pip = '0';
  // 同じ手番のまま、長い待ち表示と空欄を切り替える
  $('#acts').innerHTML = '<button>リーチ</button>';
  const tile = $('#hand .t').outerHTML;
  const waits = '<div>待ち' + ('<span class="w">' + tile + '3枚</span>').repeat(13) + '</div>';
  for (const [width, height, min] of [[375,553,280], [844,340,230], [375,553,280]]) {
    frame.width = width;
    frame.height = height;
    await new Promise(resolve => requestAnimationFrame(resolve));
    let first;
    for (const html of ['', waits, '']) {
      $('#wait').innerHTML = html;
      const rect = s => $(s).getBoundingClientRect();
      if (rect('.table').height < min) throw Error('卓が小さい ' + [width,frame.contentWindow.innerHeight,rect(".table").height]);
      const positions = ['#hand', '#acts button', '#compact-quit', '#wait'].map(s => {
        const r = rect(s);
        if (!r.height || r.top < 0 || r.bottom > height || r.left < 0 || r.right > width)
          throw Error(width + ' 画面外 ' + s);
        return [r.x, r.y];
      });
      if (first && first !== JSON.stringify(positions)) throw Error('位置が変わった ' + width);
      first = JSON.stringify(positions);
      if ($('#wait').scrollWidth > $('#wait').clientWidth) throw Error('待ちがはみ出す ' + width);
    }
  }
} finally {
  frame.remove();
}
