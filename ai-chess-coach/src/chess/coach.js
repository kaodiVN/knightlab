export const MOVE_LABELS = {
  brilliant: { title: 'Brilliant', color: 'violet', detail: 'Nước đi xuất sắc có ý tưởng chiến thuật đặc biệt. Chỉ nên dùng nhãn này khi có kiểm chứng sâu.' },
  best: { title: 'Best', color: 'green', detail: 'Nước đi tốt nhất hoặc gần như tốt nhất theo kết quả engine.' },
  excellent: { title: 'Excellent', color: 'green', detail: 'Nước đi rất tốt, chỉ làm thay đổi đánh giá ở mức nhỏ.' },
  good: { title: 'Good', color: 'blue', detail: 'Nước đi hợp lý, không làm mất nhiều lợi thế.' },
  inaccuracy: { title: 'Inaccuracy', color: 'yellow', detail: 'Một điểm chưa chính xác; đối thủ có thể tận dụng để cải thiện vị trí.' },
  mistake: { title: 'Mistake', color: 'orange', detail: 'Sai lầm đáng kể, làm thế cờ xấu đi rõ rệt.' },
  blunder: { title: 'Blunder', color: 'red', detail: 'Sai lầm nghiêm trọng, có thể làm mất lợi thế hoặc dẫn đến thua.' },
  book: { title: 'Book', color: 'muted', detail: 'Nước đi thuộc dữ liệu khai cuộc đã được xác minh. Bản hiện tại chưa tích hợp opening database.' }
};

export function classifyMove({ move, before, after, playerColor }) {
  const sign = playerColor === 'w' ? 1 : -1;
  const expected = sign * before.score;
  const actual = sign * after.score;
  const loss = Math.max(0, expected - actual);
  const isEngineBest = before.bestMove && before.bestMove.from === move.from && before.bestMove.to === move.to && (before.bestMove.promotion || null) === (move.promotion || null);

  let key;
  if (isEngineBest && loss <= 12) key = 'best';
  else if (loss <= 25) key = 'excellent';
  else if (loss <= 65) key = 'good';
  else if (loss <= 120) key = 'inaccuracy';
  else if (loss <= 250) key = 'mistake';
  else key = 'blunder';

  return { key, ...MOVE_LABELS[key], cpLoss: Math.round(loss), isEngineBest };
}

export function makeCoachComment({ move, quality, before, after, opponentReplySan }) {
  const side = move.color === 'w' ? 'Trắng' : 'Đen';
  const parts = [];
  if (quality.key === 'best') parts.push(`${side} đã chọn đúng phương án engine ưu tiên. Nước đi này giữ được chất lượng của thế cờ.`);
  else if (quality.key === 'excellent' || quality.key === 'good') parts.push(`${side} đi ${move.san}. Đây là lựa chọn hợp lý; mức hụt đánh giá ước tính khoảng ${quality.cpLoss} centipawn.`);
  else if (quality.key === 'inaccuracy') parts.push(`${side} đi ${move.san}, nhưng chưa phải lựa chọn tối ưu. Engine ước tính nước đi làm mất khoảng ${quality.cpLoss} centipawn.`);
  else if (quality.key === 'mistake') parts.push(`${side} đi ${move.san} là một sai lầm đáng chú ý. Đối thủ có cơ hội cải thiện thế cờ; mức hụt ước tính ${quality.cpLoss} centipawn.`);
  else parts.push(`${side} đi ${move.san} khiến đánh giá thay đổi đáng kể. Đây là sai lầm lớn theo lần phân tích hiện tại (${quality.cpLoss} centipawn).`);

  if (move.captured) parts.push(`Nước đi này bắt quân ${pieceName(move.captured)}.`);
  if (move.promotion) parts.push(`Tốt được phong cấp thành ${pieceName(move.promotion)}.`);
  if (move.san.includes('O-O')) parts.push('Nước đi nhập thành giúp đưa vua về vị trí an toàn hơn và phát triển xe.');
  if (move.san.includes('+')) parts.push('Nước đi tạo chiếu, vì vậy đối thủ phải xử lý mối đe dọa lên vua trước.');
  if (move.san.includes('#')) parts.push('Đây là chiếu hết; ván đấu đã kết thúc.');

  const bestSan = before.bestMove?.san;
  if (!quality.isEngineBest && bestSan) parts.push(`Phương án engine ưu tiên ở vị trí trước đó là ${bestSan}.`);
  if (opponentReplySan && !move.san.includes('#')) parts.push(`Sau nước đi này, engine đang ưu tiên ${opponentReplySan} cho bên đến lượt. Đây là phương án phản hồi tốt nhất trong lần tìm kiếm hiện tại, không phải khẳng định rằng đối thủ chắc chắn sẽ chơi nước đó.`);

  const evalText = after.score > 45 ? 'Trắng đang có lợi thế theo engine.' : after.score < -45 ? 'Đen đang có lợi thế theo engine.' : 'Đánh giá hiện tại tương đối cân bằng.';
  parts.push(evalText);
  parts.push('Lưu ý: lời giải thích hiện được tạo từ luật cờ, dữ liệu nước đi và kết quả engine; chưa dùng mô hình ngôn ngữ để suy diễn kế hoạch chiến lược dài hạn.');
  return parts.join(' ');
}

function pieceName(piece) {
  return ({ p: 'tốt', n: 'mã', b: 'tượng', r: 'xe', q: 'hậu', k: 'vua' })[piece] || piece;
}

export function formatEval(score) {
  const pawns = score / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}
