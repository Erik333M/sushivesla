import { useSelector } from 'react-redux';

const ru = (n, one, few, many) => ({ one, few }[new Intl.PluralRules('ru').select(n)] ?? many);

const WORDS = {
  hy: {
    title: 'Կառավարում', orders: 'Պատվերներ', menu: 'Մենյու', site: 'Բացել կայքը', leave: 'Դուրս գալ', password: 'Գաղտնաբառ', enter: 'Մուտք', language: 'Լեզու',
    accepting: 'Ընդունում ենք պատվերներ', notAccepting: 'Պատվերները կանգնեցված են', pause: 'Կանգնեցնել', resume: 'Վերսկսել', sound: 'Միացնել նոր պատվերի ձայնը',
    groups: { new: 'Նոր', work: 'Ընթացքում', old: 'Ավարտված' }, none: { new: 'Նոր պատվեր չկա։ Երբ գա, կհայտնվի այստեղ։', work: 'Ընթացքում պատվեր չկա։', old: 'Ավարտված պատվեր դեռ չկա։' },
    how: { delivery: 'Առաքում', pickup: 'Կվերցնի ինքը' }, pay: 'Վճարելու է', gift: 'Նվեր անիվից', discount: 'զեղչ', deliveryFee: 'Առաքում', map: 'Քարտեզ', speaks: 'Լեզուն',
    next: { new: { delivery: 'Ընդունել', pickup: 'Ընդունել' }, accepted: { delivery: 'Տվեցինք առաքիչին', pickup: 'Պատրաստ է' }, ready: { delivery: 'Առաքված է', pickup: 'Հանձնված է' } },
    status: { new: 'Նոր', accepted: 'Պատրաստվում է', ready: 'Պատրաստ / ճանապարհին', done: 'Ավարտված', cancelled: 'Չեղարկված' }, cancel: 'Չեղարկել', reopen: 'Վերաբացել', sureCancel: (n) => `Չեղարկե՞լ № ${n} պատվերը։ Հաճախորդը դա կտեսնի իր էջում։`, older: 'Ցույց տալ ավելի հինները',
    search: 'Գտնել ուտեստ', addDish: 'Նոր ուտեստ', addSection: 'Նոր բաժին', editSection: 'Փոխել բաժինը', edit: 'Փոխել', outNow: 'Այսօր չկա', has: 'Կա', dishes: (n) => `${n} ուտեստ`, nothing: 'Ոչինչ չգտնվեց։', empty: 'Այս բաժնում ուտեստ չկա։ Հաճախորդները չեն տեսնում դատարկ բաժինը։',
    section: 'Բաժին', price: 'Գին, ֏', pieces: 'Հատ', size: 'Չափ', unit: 'Միավոր', g: 'գրամ', ml: 'մլ', name: 'Անվանում', text: 'Նկարագրություն', photo: 'Լուսանկար', choose: 'Ընտրել լուսանկար', photoHint: 'Լավագույնը քառակուսի լուսանկարն է՝ սպիտակ կամ թափանցիկ ֆոնով։', inLang: { hy: 'հայերեն', ru: 'ռուսերեն', en: 'անգլերեն' },
    save: 'Պահպանել', saving: 'Պահպանվում է…', close: 'Փակել', saved: 'Պահպանված է։ Կայքում կհայտնվի կես րոպեի ընթացքում։', remove: 'Ջնջել', sureRemove: (d) => `Ընդմիշտ ջնջե՞լ «${d}»։ Եթե ուտեստը պարզապես այսօր չկա, ավելի լավ է նշել «Այսօր չկա»։`, sureRemoveSection: (d) => `Ջնջե՞լ «${d}» բաժինը։`,
    problems: { password: 'Գաղտնաբառը սխալ է։', many: 'Չափազանց շատ փորձեր։ Փորձիր 15 րոպեից։', signin: 'Մուտք գործիր նորից։', offline: 'Կապ չկա։ Ստուգիր ինտերնետը։', setup: 'Սերվերը դեռ կարգավորված չէ․ պետք են տվյալների բազա և ADMIN_PASSWORD։', server: 'Չստացվեց։ Փորձիր նորից։', name: 'Գրիր անվանումը երեք լեզվով (մինչև 90 նիշ)։', price: 'Գինը պետք է լինի ամբողջ թիվ՝ 0-ից մեծ։', pieces: 'Հատը պետք է լինի ամբողջ թիվ։', size: 'Չափը պետք է լինի ամբողջ թիվ։', text: 'Նկարագրությունը շատ երկար է։', photo: 'Այս լուսանկարը չբացվեց։ Փորձիր մեկ ուրիշը (JPG, PNG կամ WebP)։', missing: 'Սա արդեն ջնջված է։ Թարմացրու էջը։', full: 'Սկզբում տեղափոխիր կամ ջնջիր այս բաժնի ուտեստները։', section: 'Ընտրիր բաժինը։' },
  },
  ru: {
    title: 'Управление', orders: 'Заказы', menu: 'Меню', site: 'Открыть сайт', leave: 'Выйти', password: 'Пароль', enter: 'Войти', language: 'Язык',
    accepting: 'Заказы принимаются', notAccepting: 'Приём заказов остановлен', pause: 'Остановить', resume: 'Возобновить', sound: 'Включить звук новых заказов',
    groups: { new: 'Новые', work: 'В работе', old: 'Завершённые' }, none: { new: 'Новых заказов нет. Когда придёт заказ, он появится здесь.', work: 'Заказов в работе нет.', old: 'Завершённых заказов пока нет.' },
    how: { delivery: 'Доставка', pickup: 'Самовывоз' }, pay: 'К оплате', gift: 'Подарок с колеса', discount: 'скидка', deliveryFee: 'Доставка', map: 'Карта', speaks: 'Язык',
    next: { new: { delivery: 'Принять', pickup: 'Принять' }, accepted: { delivery: 'Отдали курьеру', pickup: 'Готов' }, ready: { delivery: 'Доставлен', pickup: 'Выдан' } },
    status: { new: 'Новый', accepted: 'Готовится', ready: 'Готов / в пути', done: 'Завершён', cancelled: 'Отменён' }, cancel: 'Отменить', reopen: 'Вернуть в работу', sureCancel: (n) => `Отменить заказ № ${n}? Клиент увидит это на своей странице.`, older: 'Показать более старые',
    search: 'Найти блюдо', addDish: 'Новое блюдо', addSection: 'Новый раздел', editSection: 'Изменить раздел', edit: 'Изменить', outNow: 'Сегодня нет', has: 'Есть', dishes: (n) => `${n} ${ru(n, 'блюдо', 'блюда', 'блюд')}`, nothing: 'Ничего не найдено.', empty: 'В этом разделе нет блюд. Клиенты не видят пустой раздел.',
    section: 'Раздел', price: 'Цена, ֏', pieces: 'Штук', size: 'Размер', unit: 'Единица', g: 'граммы', ml: 'мл', name: 'Название', text: 'Описание', photo: 'Фото', choose: 'Выбрать фото', photoHint: 'Лучше всего квадратное фото на белом или прозрачном фоне.', inLang: { hy: 'по-армянски', ru: 'по-русски', en: 'по-английски' },
    save: 'Сохранить', saving: 'Сохраняем…', close: 'Закрыть', saved: 'Сохранено. На сайте появится в течение полуминуты.', remove: 'Удалить', sureRemove: (d) => `Удалить «${d}» навсегда? Если блюда просто нет сегодня, лучше отметить «Сегодня нет».`, sureRemoveSection: (d) => `Удалить раздел «${d}»?`,
    problems: { password: 'Неверный пароль.', many: 'Слишком много попыток. Попробуй через 15 минут.', signin: 'Войди ещё раз.', offline: 'Нет связи. Проверь интернет.', setup: 'Сервер ещё не настроен: нужны база данных и ADMIN_PASSWORD.', server: 'Не получилось. Попробуй ещё раз.', name: 'Напиши название на трёх языках (до 90 знаков).', price: 'Цена должна быть целым числом больше нуля.', pieces: 'Количество штук должно быть целым числом.', size: 'Размер должен быть целым числом.', text: 'Описание слишком длинное.', photo: 'Это фото не открылось. Попробуй другое (JPG, PNG или WebP).', missing: 'Это уже удалено. Обнови страницу.', full: 'Сначала перенеси или удали блюда этого раздела.', section: 'Выбери раздел.' },
  },
  en: {
    title: 'Admin', orders: 'Orders', menu: 'Menu', site: 'Open the site', leave: 'Sign out', password: 'Password', enter: 'Sign in', language: 'Language',
    accepting: 'Taking orders', notAccepting: 'Orders are paused', pause: 'Pause', resume: 'Resume', sound: 'Turn on the new order sound',
    groups: { new: 'New', work: 'In progress', old: 'Finished' }, none: { new: 'No new orders. The next one will appear here.', work: 'Nothing in progress.', old: 'No finished orders yet.' },
    how: { delivery: 'Delivery', pickup: 'Pickup' }, pay: 'To pay', gift: 'Wheel prize', discount: 'discount', deliveryFee: 'Delivery', map: 'Map', speaks: 'Language',
    next: { new: { delivery: 'Accept', pickup: 'Accept' }, accepted: { delivery: 'Given to courier', pickup: 'Ready' }, ready: { delivery: 'Delivered', pickup: 'Picked up' } },
    status: { new: 'New', accepted: 'Being made', ready: 'Ready / on its way', done: 'Finished', cancelled: 'Cancelled' }, cancel: 'Cancel', reopen: 'Reopen', sureCancel: (n) => `Cancel order № ${n}? The customer will see this on their page.`, older: 'Show older ones',
    search: 'Find a dish', addDish: 'New dish', addSection: 'New section', editSection: 'Edit section', edit: 'Edit', outNow: 'Not today', has: 'Available', dishes: (n) => `${n} ${n === 1 ? 'dish' : 'dishes'}`, nothing: 'Nothing found.', empty: 'This section has no dishes. Customers do not see an empty section.',
    section: 'Section', price: 'Price, ֏', pieces: 'Pieces', size: 'Size', unit: 'Unit', g: 'grams', ml: 'ml', name: 'Name', text: 'Description', photo: 'Photo', choose: 'Choose a photo', photoHint: 'A square photo on a white or transparent background looks best.', inLang: { hy: 'in Armenian', ru: 'in Russian', en: 'in English' },
    save: 'Save', saving: 'Saving…', close: 'Close', saved: 'Saved. It will be on the site within half a minute.', remove: 'Delete', sureRemove: (d) => `Delete “${d}” for good? If it is only missing today, mark it “Not today” instead.`, sureRemoveSection: (d) => `Delete the section “${d}”?`,
    problems: { password: 'Wrong password.', many: 'Too many tries. Try again in 15 minutes.', signin: 'Please sign in again.', offline: 'No connection. Check the internet.', setup: 'The server is not set up yet: it needs a database and ADMIN_PASSWORD.', server: 'That did not work. Try again.', name: 'Enter the name in all three languages (up to 90 characters).', price: 'The price must be a whole number above zero.', pieces: 'Pieces must be a whole number.', size: 'The size must be a whole number.', text: 'The description is too long.', photo: 'This photo could not be opened. Try another one (JPG, PNG or WebP).', missing: 'This has already been deleted. Reload the page.', full: 'Move or delete the dishes in this section first.', section: 'Choose a section.' },
  },
};

export function useWords() {
  const lang = useSelector((s) => s.lang);
  const w = WORDS[lang];
  return { w, lang, problem: (code) => w.problems[code] ?? w.problems.server };
}
