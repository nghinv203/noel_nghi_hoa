/**
 * Mọi nội dung cá nhân của câu chuyện nằm ở đây.
 * Sửa chữ, tên, thư... chỉ cần sửa file này.
 */

export interface Caption {
  line: string
  en?: string
}

export interface Letter {
  greeting: string
  paragraphs: string[]
  closing: string
  signature: string
}

export const storyConfig = {
  sender: 'Nghị',
  recipient: 'Hoa',
  pronouns: { sender: 'anh', recipient: 'em' },
  theme: 'christmas-garden',
  primaryMemory: 'Ngày đầu tiên anh tỏ tình',
  language: 'vi-en',

  loading: {
    greeting: 'Đợi anh một chút nhé…',
    detail: 'Anh đang thắp đèn trong khu vườn',
  },

  gift: {
    /** Lời gọi đứng riêng một dòng phía trên, chữ lớn (tên cố định, không cho nhập). */
    address: 'Hoa,',
    title: 'Anh có một món quà nhỏ dành cho em...',
    subtitle: 'A little Christmas surprise for you.',
    action: 'Mở món quà của anh',
    tapHint: 'Hoặc chạm vào quả cầu tuyết',
  },

  captions: {
    garden: {
      line: 'Chào mừng em đến khu vườn Giáng Sinh của chúng mình.',
      en: 'Welcome to our little Christmas world.',
    },
    hearts: {
      line: 'Giữa thế giới rộng lớn này, anh thật vui vì có em xuất hiện.',
      en: 'Somehow, you became my favorite part of every day.',
    },
    confession: {
      line: 'Anh vẫn luôn trân trọng khoảnh khắc ngày đầu tiên anh lấy hết can đảm để nói lời yêu em.',
      en: 'That was the beginning of something beautiful.',
    },
    letter: {
      line: 'Anh có vài điều muốn viết cho em.',
    },
    crystal: {
      line: 'Đây là trái tim nhỏ anh muốn gửi tặng em.',
      en: 'A little piece of my heart, just for you.',
    },
  } satisfies Record<string, Caption>,

  prompts: {
    envelope: 'Chạm vào phong thư để mở',
    envelopeButton: 'Mở thư',
    heart: 'Chạm vào trái tim để đọc lời nhắn bí mật',
    heartButton: 'Đọc lời nhắn',
  },

  letter: {
    greeting: 'Em Hoa à,',
    paragraphs: [
      'Giáng Sinh năm nay, anh muốn dành tặng em một điều gì đó thật đặc biệt. Anh không chọn một món quà quá lớn. Anh chỉ muốn tự tay làm nên khu vườn nhỏ này, nơi có tuyết rơi, có ánh đèn ấm và có hai người bạn nhỏ luôn đi cạnh nhau.',
      'Anh không giỏi nói những lời hoa mỹ, nên anh chỉ nói điều thật lòng: cảm ơn em vì đã xuất hiện. Có em, những ngày bình thường của anh cũng trở nên dịu dàng hơn. Anh thấy mình muốn cố gắng nhiều hơn, kiên nhẫn hơn và biết trân trọng những điều nhỏ bé hơn.',
      'Anh vẫn nhớ ngày đầu tiên anh lấy hết can đảm để nói lời yêu em. Với anh, đó không chỉ là một lời tỏ tình, mà là lúc anh chọn mở lòng mình với một người thật quan trọng. Đến bây giờ, anh vẫn biết ơn vì hôm ấy mình đã đủ dũng cảm.',
      'Anh không hứa những điều lớn lao. Anh chỉ hứa sẽ lắng nghe em nhiều hơn, ở bên em cả những ngày vui lẫn những ngày mệt mỏi, ủng hộ những điều em muốn làm và chăm sóc em bằng tất cả sự chân thành anh có.',
      'Mong rằng sau mùa Giáng Sinh này, chúng mình sẽ còn cùng nhau đón thêm thật nhiều mùa Giáng Sinh nữa. Có thể không phải lúc nào cũng hoàn hảo, nhưng mình luôn có nhau.',
    ],
    closing: 'Giáng Sinh an lành nhé, em của anh.',
    signature: 'Nghị',
    action: 'Anh còn một món quà nữa...',
  } satisfies Letter & { action: string },

  secret: {
    title: 'Lá thư bí mật',
    paragraphs: [
      'Anh không biết tương lai sẽ có bao nhiêu điều chờ đợi chúng mình, nhưng anh mong rằng trong những mùa Giáng Sinh tiếp theo, người cùng anh đón những khoảnh khắc ấy vẫn sẽ là em.',
      'Cảm ơn em vì đã đến bên anh, Hoa.',
    ],
    signature: 'Nghị',
  },

  finale: {
    title: 'Merry Christmas, Hoa ❤️',
    line: 'Anh mong chúng mình sẽ còn cùng nhau đón thật nhiều mùa Giáng Sinh nữa.',
    en: 'With love, from Nghị.',
  },

  ui: {
    continue: 'Tiếp tục',
    replay: 'Xem lại',
    restart: 'Bắt đầu lại',
    progress: (current: number, total: number) => `Cảnh ${current} trên ${total}`,
    audioError: 'Không phát được nhạc, nhưng khu vườn vẫn đang chờ em.',
    fallbackNote: 'Thiết bị này chưa hiển thị được 3D, nên anh vẽ khu vườn bằng tranh cho em xem nhé.',
  },
} as const

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}
