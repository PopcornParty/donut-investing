// charts.js - Simple canvas charts
function drawLineChart(canvas, points, label) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width = canvas.offsetWidth || 600;
  const h = canvas.height = 200;
  ctx.clearRect(0,0,w,h);
  if (!points || points.length < 2) {
    ctx.fillStyle = '#6b7280';
    ctx.fillText('Insufficient data for chart', 20, h/2);
    return;
  }
  const prices = points.map(p => p.price);
  const min = Math.min(...prices), max = Math.max(...prices);
  const range = max - min || 1;
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = (i / (points.length - 1)) * (w - 40) + 20;
    const y = h - 20 - ((p.price - min) / range) * (h - 40);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '12px sans-serif';
  ctx.fillText(label || 'Price', 20, 15);
}
