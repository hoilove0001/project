(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SWChars = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // docs/kit-ref/characters.json의 키트 순서와 원문을 유지한다. file://에서도 별도 요청 없이 쓴다.
  const labels = { default: '기본', happy: '기쁨', thinking: '생각', surprised: '놀람' };
  const poses = Object.keys(labels);
  const friends = new Map();
  for (const { id, name, english, species, role, description, palette, actions } of [
    {
      id: 'solbami', name: '솔밤이', english: 'Solbami', species: '레서판다', role: '숲길 안내원',
      description: '갈림길마다 꼬리의 줄무늬를 하나씩 세며 길을 외워요. 청록색 가방에는 가장 조용한 산책길을 그린 지도가 들어 있어요.',
      palette: { field: '#ffaf7d', ink: '#662f20', tint: '#ffe5cc' },
      actions: {
        default: '청록 가방을 메고 앞발을 들어 인사해요.',
        happy: '꼬리를 옆으로 말고 두 앞발을 활짝 펴 달려요.',
        thinking: '접이식 지도를 펴서 갈림길을 살펴봐요.',
        surprised: '두 앞발을 볼에 대고 한 발을 번쩍 들어요.'
      }
    },
    {
      id: 'dalpong', name: '달퐁', english: 'Dalpong', species: '롭이어 토끼', role: '하루 기록가',
      description: '긴 귀 한쪽을 수첩에 끼워 어제 쓴 쪽을 표시해 둬요. 새 장을 펼치기 전에 자두색 리본을 매만지는 버릇이 있어요.',
      palette: { field: '#d7afe1', ink: '#58265b', tint: '#f5e8f7' },
      actions: {
        default: '늘어진 귀 옆으로 분홍 발바닥을 보여 줘요.',
        happy: '긴 귀를 펼치며 두 앞발을 들어 웃어요.',
        thinking: '초록 수첩을 펼치고 기록을 읽어요.',
        surprised: '눈이 동그래져 두 앞발을 리본 옆까지 올려요.'
      }
    },
    {
      id: 'mulbit', name: '물빛', english: 'Mulbit', species: '수달', role: '보물 보관인',
      description: '조개껍데기 안쪽에 햇빛을 비춰 색을 구별해요. 노란 목수건에는 가장 아끼는 조개를 한 개만 싸 둬요.',
      palette: { field: '#84d4cf', ink: '#174746', tint: '#d8f5f2' },
      actions: {
        default: '노란 목수건을 두르고 고개를 기울여 인사해요.',
        happy: '한쪽 뒷발을 뻗으며 앞발을 맞대며 웃어요.',
        thinking: '분홍 조개껍데기를 두 앞발에 올려 살펴요.',
        surprised: '꼬리를 짚고 주저앉아 네 발을 번쩍 들어요.'
      }
    },
    {
      id: 'saebyeok', name: '새벽', english: 'Saebyeok', species: '물총새', role: '강변 관찰자',
      description: '물이 잔잔해지는 새벽마다 쌍안경으로 물결을 훑어요. 주황빛 배가 수면에 비치면 아침 관찰을 마칠 시간이에요.',
      palette: { field: '#8bbedf', ink: '#173d63', tint: '#e0effc' },
      actions: {
        default: '파란 날개 하나를 들어 인사해요.',
        happy: '부리를 활짝 벌리고 두 날개를 높이 펴요.',
        thinking: '날개로 감싼 쌍안경을 내려다봐요.',
        surprised: '두 발을 앞으로 내밀고 부리를 크게 벌려요.'
      }
    },
    {
      id: 'doram', name: '도람', english: 'Doram', species: '아기 사슴', role: '계절 달력지기',
      description: '나뭇잎이 처음 물든 날을 해마다 달력에 적어요. 산호색 리본과 꼭 같은 빛깔의 잎을 찾으면 단풍 소식을 전해요.',
      palette: { field: '#edb193', ink: '#6b3b2f', tint: '#ffebd9' },
      actions: {
        default: '붉은 리본 옆으로 한쪽 발굽을 들어요.',
        happy: '눈을 감고 네 발을 띄워 힘차게 뛰어요.',
        thinking: '초록 잎을 두 발굽으로 잡고 잎맥을 살펴요.',
        surprised: '몸을 뒤로 젖히며 두 앞발을 들어요.'
      }
    },
    {
      id: 'jeomsol', name: '점솔', english: 'Jeomsol', species: '고슴도치', role: '수량 점검원',
      description: '사과를 셀 때마다 민트색 허리 가방에 씨앗 한 알을 넣어요. 가장 작은 사과도 빼놓지 않는 꼼꼼한 친구예요.',
      palette: { field: '#a9ddbb', ink: '#234b3a', tint: '#e3f6e9' },
      actions: {
        default: '민트색 가방을 차고 앞발로 인사해요.',
        happy: '한 발을 들고 두 앞발을 활짝 펼쳐 웃어요.',
        thinking: '빨간 사과를 두 앞발로 꼭 쥐고 살펴봐요.',
        surprised: '양쪽 볼에 앞발을 대고 다리를 앞으로 뻗어요.'
      }
    },
    {
      id: 'podong', name: '포동', english: 'Podong', species: '삼색고양이', role: '숲길 제빵사',
      description: '빵이 익어 가는 냄새를 맡으면 수염 끝이 먼저 움직여요. 초록 앞치마 주머니에는 단골들의 취향을 적은 쪽지가 가득해요.',
      palette: { field: '#f6bc78', ink: '#613e19', tint: '#fff0d3' },
      actions: {
        default: '초록 앞치마를 두르고 한쪽 앞발을 들어요.',
        happy: '눈을 감고 분홍 발바닥을 드러내며 뛰어요.',
        thinking: '노릇하게 구운 빵을 코앞에 들고 살펴요.',
        surprised: '꼬리를 치켜들고 두 앞발을 활짝 벌려요.'
      }
    },
    {
      id: 'huchu', name: '후추', english: 'Huchu', species: '웰시코기', role: '운동 짝꿍',
      description: '공이 한 번 튀는 동안 짧은 다리로 세 걸음이나 달려요. 파란 반다나를 두르면 누구보다 먼저 운동장에 나와 있어요.',
      palette: { field: '#8bb3ef', ink: '#263e75', tint: '#e0ecff' },
      actions: {
        default: '파란 목수건을 두르고 앞발을 흔들어요.',
        happy: '두 눈을 감고 한 발로 힘차게 뛰어요.',
        thinking: '빨간 공의 바느질 선을 내려다봐요.',
        surprised: '두 귀를 쫑긋 세우고 다리를 앞으로 차올려요.'
      }
    },
    {
      id: 'sonamu', name: '소나무', english: 'Sonamu', species: '하늘다람쥐', role: '목표 수집가',
      description: '도토리를 하나 모을 때마다 이웃 나무로 한 번씩 날아가요. 자주색 목도리가 펄럭이는 곳이 오늘의 도착점이에요.',
      palette: { field: '#c19eab', ink: '#542439', tint: '#f5e1e8' },
      actions: {
        default: '한쪽 앞발을 들어 날개막을 보여 줘요.',
        happy: '두 팔과 다리를 활짝 펴고 날아올라요.',
        thinking: '커다란 도토리를 쥐고 무늬를 살펴요.',
        surprised: '눈을 동그랗게 뜨고 날개막을 펼쳐요.'
      }
    },
    {
      id: 'noari', name: '노아리', english: 'Noari', species: '흰머리오목눈이', role: '숲속 우편배달부',
      description: '긴 꼬리로 균형을 잡고 가느다란 가지 끝까지 편지를 날라요. 겨자색 목도리가 보이면 숲속 친구들이 창문을 열어요.',
      palette: { field: '#f4cc6c', ink: '#584218', tint: '#fff4cd' },
      actions: {
        default: '긴 꼬리를 옆으로 내리고 날개로 인사해요.',
        happy: '두 날개를 들어 올리고 한쪽 발을 뻗어요.',
        thinking: '하트가 붙은 봉투를 양 날개로 감싸 살펴요.',
        surprised: '날개를 펴고 부리를 동그랗게 벌려요.'
      }
    },
    {
      id: 'dusil', name: '두실', english: 'Dusil', species: '알파카', role: '색실 배합가',
      description: '한 올은 햇볕에서, 한 올은 그늘에서 골라 실을 꼬아요. 가장 좋아하는 두 색은 장밋빛 숄에 나란히 들어 있어요.',
      palette: { field: '#ecabba', ink: '#6a2f4c', tint: '#ffe6ed' },
      actions: {
        default: '분홍 숄을 두르고 발굽 하나를 들어요.',
        happy: '눈을 감고 두 앞발을 펼치며 한 발로 뛰어요.',
        thinking: '파란 실뭉치를 발굽 사이에 올려 살펴요.',
        surprised: '두 발굽을 가슴까지 올리고 뒷다리를 뻗어요.'
      }
    },
    {
      id: 'dubak', name: '두박', english: 'Dubak', species: '카피바라', role: '산책 사진가',
      description: '파란 배낭에 카메라를 넣고 매일 같은 연못으로 가요. 셔터를 누르기 전에 두 박자 기다리면 꼭 재미있는 일이 생긴대요.',
      palette: { field: '#b5b7ea', ink: '#373566', tint: '#e9ebfd' },
      actions: {
        default: '파란 배낭을 메고 앞발을 들어 인사해요.',
        happy: '배낭을 멘 채 발을 들어 뛰며 웃어요.',
        thinking: '두 앞발로 카메라를 잡고 설정을 확인해요.',
        surprised: '입을 동그랗게 벌리고 발을 들어 올려요.'
      }
    },
    {
      id: 'padorong', name: '파도롱', english: 'Padorong', species: '아기 점박이물범', role: '해안 길잡이',
      description: '주황색 목도리를 두르고 작은 가방에 나침반을 넣어 다녀요. 해무가 짙은 날에도 파도 소리로 어느 쪽이 해변인지 알아채요.',
      palette: { field: '#84c8dc', ink: '#214557', tint: '#def3f8' },
      actions: {
        default: '줄무늬 목도리를 두르고 한쪽 지느러미로 인사해요.',
        happy: '양 지느러미를 펼치고 꼬리를 들어 웃어요.',
        thinking: '금빛 나침반 뚜껑을 열고 바늘을 살펴요.',
        surprised: '두 지느러미를 볼에 대고 고개를 들어요.'
      }
    },
    {
      id: 'badami', name: '바다미', english: 'Badami', species: '고래상어', role: '바닷길 설계자',
      description: '등에 난 흰 점을 별자리처럼 이어 바닷길을 그려요. 돌아올 때는 다른 산호초를 지나도록 해도에 길을 두 개씩 표시해요.',
      palette: { field: '#8fbfdd', ink: '#183f62', tint: '#e0f0fa' },
      actions: {
        default: '작은 가방을 메고 한쪽 지느러미를 들어요.',
        happy: '배를 위로 젖히며 활짝 웃어요.',
        thinking: '섬과 파도가 그려진 해도를 펼쳐 봐요.',
        surprised: '지느러미를 펼치고 입을 동그랗게 벌려요.'
      }
    },
    {
      id: 'songul', name: '송울', english: 'Songul', species: '천산갑', role: '흔적 감정가',
      description: '모래에 남은 발자국을 돋보기로 들여다보는 걸 좋아해요. 복숭앗빛 비늘 사이에 작은 모래알이 끼어도 관찰을 멈추지 않아요.',
      palette: { field: '#f5b69c', ink: '#643432', tint: '#ffe9df' },
      actions: {
        default: '비늘 꼬리를 바닥에 대고 한쪽 앞발을 들어요.',
        happy: '파란 목도리를 휘날리며 한 발로 뛰어요.',
        thinking: '돋보기를 코앞에 들고 렌즈를 들여다봐요.',
        surprised: '발톱이 보이도록 앞발을 올리고 뒤로 물러나요.'
      }
    },
    {
      id: 'borong', name: '보롱', english: 'Borong', species: '사막여우', role: '별빛 소원지기',
      description: '큰 귀로 모래 언덕 너머의 작은 소원까지 들어요. 연보라 목도리에 별빛을 담아 밤길을 걷는 친구에게 나눠 줘요.',
      palette: { field: '#c6afe8', ink: '#493363', tint: '#f1e6ff' },
      actions: {
        default: '큼직한 귀를 세우고 분홍 발바닥을 보여 줘요.',
        happy: '두 앞발을 활짝 펴고 꼬리를 들어 뛰어요.',
        thinking: '노란 별을 두 앞발로 받쳐 들여다봐요.',
        surprised: '앞발을 들고 한쪽 뒷발을 앞으로 쭉 뻗어요.'
      }
    }
  ]) {
    const states = {};
    for (const pose of poses) {
      const label = labels[pose];
      const action = actions[pose];
      const alt = species + ' ' + name + '의 ' + label + ' 표정. ' + action;
      states[pose] = Object.freeze({ label, action, alt });
    }
    friends.set(id, Object.freeze({
      id, name, english, species, role, description,
      palette: Object.freeze(palette),
      states: Object.freeze(states)
    }));
  }
  const ids = Object.freeze(Array.from(friends.keys()));
  const CAST = Object.freeze({
    start: 'solbami', home: 'solbami', levels: 'solbami', activities: 'solbami',
    flash: 'dalpong', listen: 'borong', match: 'mulbit', context: 'noari',
    result: 'jeomsol', check: 'songul', collection: 'sonamu'
  });

  function get(id) {
    return friends.get(id) || null;
  }

  function poseOf(state) {
    return poses.includes(state) ? state : 'default';
  }

  function src(id, state, size) {
    if (!friends.has(id)) return '';
    const pose = poseOf(state);
    const suffix = pose === 'default' ? '' : '-' + pose;
    return 'assets/characters/' + id + suffix + (size === 'lg' ? '.webp' : '-256.webp');
  }

  function srcset(id, state) {
    if (!friends.has(id)) return '';
    return src(id, state) + ' 256w, ' + src(id, state, 'lg') + ' 512w';
  }

  function alt(id, state) {
    const friend = get(id);
    return friend ? friend.states[poseOf(state)].alt : '';
  }

  function stateFor(event) {
    switch (event) {
      case 'listening': case 'waiting': case 'loading': return 'thinking';
      case 'wrong': case 'missing': case 'novoice': return 'surprised';
      case 'correct': case 'complete': case 'unlock': case 'streak': return 'happy';
      default: return 'default';
    }
  }

  function nextPose(current) {
    return poses[(poses.indexOf(current) + 1) % poses.length];
  }

  // 같은 숲길 안내를 쓰는 화면도 지금 누를 곳은 따로 알려 준다.
  const mapGuide = {
    listening: ['길을 따라가며 소리를 들어 봐요.', '어떤 소리가 날까요? 귀를 기울여 봐요.'],
    waiting: ['갈림길을 살피고 있어요. 잠깐만 기다려요.', '길을 찾을 동안 지도를 살펴봐요.'],
    loading: ['지도를 펴고 있어요. 잠깐만 기다려요.', '숲길을 그리는 동안 잠시 쉬어요.'],
    wrong: ['괜찮아요. 다른 길을 골라 볼까요?', '갈림길에서 천천히 다시 골라 봐요.']
  };
  const noWords = ['단어 파일을 고르려면 선생님께 알려 주세요.', '‘words.csv 파일 고르기’를 눌러요.'];

  const lines = {
    start: {
      enter: ['숲에 가기 전에 ‘소리 확인’을 눌러요.', '안녕! ‘소리 확인’을 눌러 볼까요?'],
      idle: ['인사가 들렸으면 ‘네’를 눌러요.', '한 번 더 듣고 싶으면 ‘다시 듣기’를 눌러요.'],
      listening: ['영어로 하는 인사를 들어 봐요.', '귀를 쫑긋! 인사 소리를 들어 봐요.'],
      waiting: ['영어 목소리를 찾고 있어요. 잠시 기다려요.', '소리를 준비하는 동안 잠깐 쉬어요.'],
      loading: ['숲길 지도를 펴고 있어요. 잠시 기다려요.', '단어를 모으는 동안 잠깐만 기다려요.'],
      wrong: ['‘다시 듣기’를 눌러 인사를 들어 봐요.', '잘 안 들리면 ‘다시 듣기’를 눌러요.'],
      missing: noWords,
      correct: ['잘 들었어요! 이제 숲길을 골라요.', '인사를 들었군요! 같이 출발해요.'],
      complete: ['준비를 잘했어요! 지도를 펴 봐요.', '준비 끝! 가고 싶은 길을 골라요.']
    },
    home: Object.assign({}, mapGuide, {
      enter: ['솔밤이와 숲에 가려면 ‘시작하기’를 눌러요.', '‘시작하기’를 눌러 지도를 열어요.'],
      idle: ['어느 길이 좋을까요? 지도를 살펴봐요.', '걷고 싶은 길을 눌러 봐요.'],
      missing: noWords,
      correct: ['좋은 길이에요! 함께 걸어 봐요.', '잘 골랐어요! 숲으로 들어가요.'],
      complete: ['잘 다녀왔어요! 새 길도 걸어 봐요.', '한 바퀴 돌았네요! 다음 길을 골라요.']
    }),
    levels: Object.assign({}, mapGuide, {
      enter: ['지도를 보고 레벨을 골라 봐요.', '레벨 1과 2 중 하나를 눌러요.'],
      idle: ['단어 길이를 보고 레벨을 골라요.', '읽고 싶은 단어가 있는 길을 눌러요.'],
      missing: ['먼저 레벨 하나를 눌러 주세요.', '어느 레벨로 갈지 골라 봐요.'],
      correct: ['잘 골랐어요! 할 일을 골라 봐요.', '좋아요! 다음엔 활동을 골라요.'],
      complete: ['길을 잘 찾았어요! 활동을 골라요.', '레벨 선택 끝! 활동을 살펴봐요.']
    }),
    activities: Object.assign({}, mapGuide, {
      enter: ['숲길에서 하고 싶은 활동을 골라요.', '네 가지 활동 중 하나를 눌러 봐요.'],
      idle: ['처음이라면 단어 카드부터 볼까요?', '마음에 드는 활동을 눌러 봐요.'],
      missing: ['준비된 활동을 하나 골라 봐요.', '열린 길에서 할 일을 골라요.'],
      correct: ['잘 골랐어요! 친구를 만나러 가요.', '좋아요! 첫 단어를 만나 봐요.'],
      complete: ['한 판 해냈어요! 다음 활동을 골라요.', '끝까지 왔어요! 다른 길도 가 봐요.']
    }),
    flash: {
      enter: ['달퐁의 수첩을 펴고 단어를 들어요.', '카드의 큰 글자를 읽어 봐요.'],
      idle: ['카드 아래 문장도 읽어 볼까요?', '다 읽었으면 ‘다음’을 눌러요.'],
      listening: ['단어를 듣고 문장까지 들어 봐요.', '귀를 기울여 문장 속 단어를 찾아요.'],
      waiting: ['수첩을 넘기는 동안 단어를 떠올려요.', '다음 장을 펼 때까지 잠시 기다려요.'],
      loading: ['수첩에 단어를 적고 있어요. 잠시 기다려요.', '카드를 꺼낼 동안 잠깐 쉬어요.'],
      wrong: ['단어를 다시 듣고 따라 해 봐요.', '천천히 카드의 글자를 다시 읽어요.'],
      missing: ['먼저 단어 소리를 들어 봐요.', '수첩 속 단어를 한 번 읽어 봐요.'],
      correct: ['잘 읽었어요! 문장도 따라 해 봐요.', '멋져요! 다음 장을 펼쳐 봐요.'],
      complete: ['열 장을 다 봤어요! 기억나는 단어를 말해 봐요.', '수첩을 다 채웠어요! 한 단어를 떠올려요.']
    },
    listen: {
      enter: ['보롱과 함께 듣고 단어를 골라요.', '귀를 쫑긋! 들린 단어를 눌러요.'],
      idle: ['어떤 단어였나요? 하나를 골라요.', '한 번 더 들으려면 ‘다시 듣기’를 눌러요.'],
      listening: ['같은 단어가 두 번 들려요. 잘 들어요.', '귀를 쫑긋 세우고 끝까지 들어 봐요.'],
      waiting: ['다음 소리를 기다리며 보기를 살펴봐요.', '소리가 다시 날 때까지 귀를 기울여요.'],
      loading: ['들을 단어를 모으고 있어요. 잠시 기다려요.', '소리를 준비하는 동안 잠깐 쉬어요.'],
      wrong: ['다시 듣고 다른 단어를 골라 봐요.', '첫소리를 잘 듣고 다시 찾아봐요.'],
      missing: ['들은 단어를 하나 눌러 주세요.', '다시 듣고 같은 단어를 찾아요.'],
      correct: ['잘 들었어요! 그 단어를 따라 해 봐요.', '소리를 딱 찾았어요! 함께 읽어 봐요.'],
      complete: ['끝까지 잘 들었어요! 별을 세어 봐요.', '열 문제를 해냈어요! 별을 만나러 가요.']
    },
    match: {
      enter: ['소리 카드와 단어 카드의 짝을 찾아요.', '물빛과 보물 찾기! 소리 카드를 눌러요.'],
      idle: ['소리를 듣고 짝이 될 단어를 골라요.', '짝이 될 카드를 한 장 더 열어 봐요.'],
      listening: ['두 번 들려요. 어떤 단어인지 들어 봐요.', '카드 속 소리에 귀를 기울여 봐요.'],
      waiting: ['카드가 닫힐 때까지 자리를 기억해요.', '카드가 돌아올 때까지 잠시 기다려요.'],
      loading: ['카드를 섞고 있어요. 잠깐만 기다려요.', '보물 카드를 펼 때까지 잠시 쉬어요.'],
      wrong: ['이 자리를 기억하고 다른 짝을 찾아요.', '괜찮아요. 소리를 듣고 다시 짝지어 봐요.'],
      missing: ['다른 쪽 카드도 한 장 열어 봐요.', '짝을 지을 카드를 하나 더 골라요.'],
      correct: ['한 쌍을 찾았어요! 다음 짝도 찾아요.', '보물을 찾았어요! 단어를 읽어 봐요.'],
      complete: ['네 쌍을 다 모았어요! 별을 세어 봐요.', '보물 찾기 성공! 별을 확인해요.']
    },
    context: {
      enter: ['노아리의 편지에 빠진 단어를 찾아요.', '문장을 듣고 빈칸을 채워 봐요.'],
      idle: ['빈칸에 들어갈 단어를 눌러요.', '편지를 다시 듣고 단어를 골라 봐요.'],
      listening: ['편지 속 문장을 끝까지 들어 봐요.', '빈칸에서 어떤 말이 들리는지 들어요.'],
      waiting: ['편지를 펼 동안 빈칸을 찾아봐요.', '문장이 나올 때까지 잠깐 기다려요.'],
      loading: ['편지를 가져오고 있어요. 잠시 기다려요.', '편지 봉투를 열 때까지 잠깐 쉬어요.'],
      wrong: ['문장을 다시 듣고 다른 단어를 넣어 봐요.', '빈칸 앞뒤를 잘 듣고 다시 골라요.'],
      missing: ['편지에 넣을 단어를 하나 골라요.', '빈칸에 어울리는 단어를 눌러요.'],
      correct: ['딱 맞아요! 채운 문장을 읽어 봐요.', '편지를 잘 채웠어요! 뜻도 살펴봐요.'],
      complete: ['편지 열 통 완성! 별을 세어 봐요.', '마지막 편지까지 썼어요! 별을 확인해요.']
    },
    result: {
      enter: ['점솔과 오늘 모은 별을 세어 봐요.', '오늘 해낸 일을 함께 살펴봐요.'],
      idle: ['한 번 더 하려면 다시 하기를 눌러요.', '다음에 할 활동을 골라 봐요.'],
      listening: ['기억에 남는 단어를 듣고 따라 해 봐요.', '소리를 듣고 배운 단어를 떠올려요.'],
      waiting: ['별을 세는 동안 배운 단어를 떠올려요.', '별이 다 뜰 때까지 지켜봐요.'],
      loading: ['모은 별을 세고 있어요. 잠깐만 기다려요.', '오늘의 기록을 펼 때까지 잠시 쉬어요.'],
      wrong: ['천천히 기록을 다시 살펴봐요.', '다시 해 보고 싶은 활동을 골라요.'],
      missing: ['이제 할 일을 하나 골라요.', '더 연습하려면 다시 하기를 눌러요.'],
      correct: ['잘 해냈어요! 오늘 배운 단어를 말해 봐요.', '잘했어요! 도감에서 친구를 만나 봐요.'],
      complete: ['끝까지 해냈어요! 배운 단어를 친구에게 말해요.', '멋져요! 선생님께 오늘 배운 단어를 들려드려요.']
    },
    check: {
      enter: ['송울과 영어 소리를 확인해요.', '돋보기로 보듯 단어 목록을 살펴봐요.'],
      idle: ['영어 소리를 재생해 들어 봐요.', '레벨마다 단어 수를 살펴봐요.'],
      listening: ['영어로 잘 들리는지 확인해요.', '시험 소리를 끝까지 들어 봐요.'],
      waiting: ['목소리를 찾을 때까지 잠깐 기다려요.', '소리 점검이 끝날 때까지 기다려요.'],
      loading: ['단어를 세고 있어요. 잠시 기다려요.', '목록을 불러올 때까지 잠깐 기다려요.'],
      wrong: ['표시된 줄을 다시 살펴봐요.', '단어와 문장을 한 번 더 확인해요.'],
      missing: ['비어 있는 칸을 찾아봐요.', '빠진 단어가 있는지 살펴봐요.'],
      novoice: ['기기의 영어 목소리 설정을 확인해요.', '영어 소리를 켜고 다시 들어 봐요.'],
      correct: ['잘 들려요! 단어도 확인해 봐요.', '잘 살펴봤어요! 다음 줄도 확인해요.'],
      complete: ['점검 끝! 처음으로 돌아가요.', '다 살펴봤어요! 숲길로 가 봐요.']
    },
    collection: {
      enter: ['소나무와 만난 친구들을 살펴봐요.', '도감에서 보고 싶은 친구를 골라요.'],
      idle: ['새로 만난 친구를 눌러 봐요.', '다음 친구까지 별이 몇 개 더 필요한지 봐요.'],
      listening: ['소리를 듣고 친구를 떠올려요.', '누구의 소리일까요? 귀를 기울여요.'],
      waiting: ['친구가 나올 때까지 잠깐 기다려요.', '도감이 열리면 친구 그림을 눌러 봐요.'],
      loading: ['친구들을 모으고 있어요. 잠시 기다려요.', '도감을 펼 동안 잠깐 쉬어요.'],
      wrong: ['숨어 있는 친구는 별을 모아 만나 봐요.', '먼저 만난 친구를 골라 볼까요?'],
      missing: ['보고 싶은 친구를 하나 골라요.', '도감에서 친구 그림을 눌러 봐요.'],
      correct: ['친구를 찾았어요! 이름을 불러 봐요.', '잘 찾았어요! 친구 이야기도 읽어 봐요.'],
      complete: ['모두 모았어요! 친구 이름을 불러 봐요.', '도감을 다 채웠어요! 친구에게 소개해 봐요.']
    }
  };

  const tapLines = {
    solbami: ['솔밤이예요. 꼬리 줄무늬를 세며 같이 걸어요!', '잘하고 있어요! 한 걸음씩 가 봐요.'],
    dalpong: ['달퐁이에요. 긴 귀로 표시해 둔 수첩을 같이 봐요!', '잘 읽고 있어요! 한 단어씩 따라 해 봐요.'],
    borong: ['보롱이에요. 제 큰 귀에 소원을 속삭여 봐요!', '귀를 잘 기울였어요! 천천히 골라 봐요.'],
    mulbit: ['물빛이에요. 함께 보물 같은 조개를 모아 봐요!', '잘 찾고 있어요! 카드 자리를 기억해 봐요.'],
    noari: ['노아리예요. 가지 끝까지 편지를 전해 볼까요?', '한 칸씩 잘 채우고 있어요! 또 읽어 봐요.'],
    jeomsol: ['점솔이에요. 사과마다 씨앗을 하나씩 담아 봐요!', '끝까지 해냈어요! 스스로에게 박수를 쳐요!'],
    songul: ['송울이에요. 돋보기로 발자국을 찾아볼까요?', '꼼꼼히 잘 보고 있어요! 한 줄씩 살펴봐요.'],
    sonamu: ['소나무예요. 도토리를 모아 옆 나무로 날아 봐요!', '차곡차곡 잘 모았어요! 친구를 골라 봐요.']
  };
  const noVoice = ['소리가 안 들리면 선생님께 알려 주세요.', '영어 소리가 안 나요. 선생님을 불러요.'];
  const cheerNext = new Set();

  function line(scene, event, opts) {
    if (!Object.prototype.hasOwnProperty.call(CAST, scene)) scene = 'start';
    const { rng, count, name } = opts || {};
    const id = CAST[scene];
    const script = lines[scene];
    let choices;
    if (event === 'tap') {
      choices = tapLines[id];
    } else if (event === 'unlock') {
      const trimmed = typeof name === 'string' ? name.trim() : '';
      const friend = trimmed && trimmed.length <= 12 ? trimmed : '새 친구';
      choices = ['별을 잘 모았어요! ' + friend + '에게 인사해요.', '반가워요, ' + friend + '! 도감에서 만나 봐요.'];
    } else if (event === 'streak') {
      const streak = Number.isSafeInteger(count) && count > 0 ? '연속 ' + count + '번' : '연속 정답';
      choices = [streak + '! 스스로에게 박수를 쳐요.', streak + '! 단어를 소리 내어 읽어 봐요.'];
    } else if (event === 'novoice') {
      choices = script.novoice || noVoice;
    } else {
      choices = Object.prototype.hasOwnProperty.call(script, event) ? script[event] : script.enter;
    }

    // 실제로 누를 때는 친구마다 소개와 응원을 번갈아 한다. 테스트용 난수는 순서에 영향을 주지 않는다.
    let index;
    if (event === 'tap' && typeof rng !== 'function') {
      index = cheerNext.has(id) ? 1 : 0;
      if (index) cheerNext.delete(id);
      else cheerNext.add(id);
    } else {
      const roll = typeof rng === 'function' ? rng() : Math.random();
      index = Math.floor(roll * choices.length);
    }
    return { id, state: stateFor(event), text: choices[index] || choices[0] };
  }

  return { ids, get, src, srcset, alt, CAST, stateFor, line, nextPose };
});
