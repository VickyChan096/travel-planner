// 範例頁的假資料，不會連到試算表
import { Spot, TripData } from '../src/data/tripApi';
import photo from '../src/assets/sunglasses.webp';

const spot = (id: string, fields: Partial<Spot>): Spot => ({
  id, version: '1', date: '2027-04-03', start: '', end: '', name: '', category: '景點', status: '確定', address: '', mapUrl: '',
  description: '', image: '', lat: null, lng: null, ...fields,
});

export const DATA: TripData = {
  trip: {
    id: 'example', version: '1', name: '東京、河口湖三日', startDate: '2027-04-03', endDate: '2027-04-05', destination: '東京、河口湖',
    members: ['小美', '阿德'], currency: 'JPY', homeCurrency: 'TWD', timezone: 'Asia/Tokyo', cover: '', archived: false, spent: 1320,
    location: '', color: '',
  },
  tickets: [
    { id: 't1', version: '1', date: '2027-04-03', type: '飛機', kind: '去程', company: '範例航空', number: 'EX 101', from: '桃園 TPE', to: '成田 NRT', departure: '08:30', arrival: '12:40', duration: '' },
    { id: 't2', version: '1', date: '2027-04-05', type: '高鐵', kind: '轉乘', company: '範例鐵路', number: '205', from: '東京', to: '三島', departure: '09:00', arrival: '09:50', duration: '' },
    { id: 't3', version: '1', date: '2027-04-05', type: '客運', kind: '轉乘', company: '範例巴士', number: '12', from: '三島', to: '河口湖', departure: '10:20', arrival: '12:00', duration: '' },
    { id: 't4', version: '1', date: '2027-04-05', type: '出租車', kind: '', company: '', number: '', from: '河口湖車站', to: '飯店', departure: '12:10', arrival: '12:25', duration: '' },
    { id: 't5', version: '1', date: '2027-04-05', type: '船', kind: '', company: '範例遊船', number: '', from: '河口湖', to: '大石公園', departure: '14:00', arrival: '14:30', duration: '' },
    { id: 't6', version: '1', date: '2027-04-05', type: '其他', kind: '', company: '', number: '', from: '大石公園', to: '飯店', departure: '16:00', arrival: '16:20', duration: '' },
  ],
  days: [{ id: 'd1', version: '1', date: '2027-04-03', theme: '淺草散步' }],
  spots: [
    spot('s1', {
      name: '淺草寺', start: '09:00', end: '10:30', address: '東京都台東区浅草2-3-1', lat: 35.7148, lng: 139.7967, image: photo,
      description: '先到雷門拍照，再沿著仲見世通往裡面走。\n地鐵淺草站 1 號出口，走路 5 分鐘。', links: '官方網站：https://www.senso-ji.jp/',
    }),
    spot('s2', { name: '上野公園', start: '11:00', end: '13:00', lat: 35.7156, lng: 139.7745 }),
    spot('s3', { name: '下雨就去國立博物館', status: '備案' }),
  ],
  expenses: [
    { id: 'e1', version: '1', date: '2027-04-03', item: '晴空塔門票', amount: 4200, currency: 'JPY', rate: 0.22, category: '門票', paidBy: '小美', splitWith: '', payment: '信用卡', note: '線上先買比較便宜' },
    { id: 'e2', version: '1', date: '2027-04-04', item: '拉麵', amount: 1800, currency: 'JPY', rate: 0.22, category: '餐飲', paidBy: '阿德', splitWith: '', payment: '現金', note: '' },
  ],
  checklist: [
    { id: 'c1', version: '1', kind: '待辦', title: '訂飯店', category: '住宿', owner: '小美', dueDate: '2027-02-01', important: true, done: false },
    { id: 'c2', version: '1', kind: '待辦', title: '買網路卡', category: '', owner: '', dueDate: '', important: false, done: true },
    { id: 'c3', version: '1', kind: '行李', title: '充電器', category: '電器', owner: '小美', dueDate: '', important: false, done: false },
    { id: 'c4', version: '1', kind: '行李', title: '護照', category: '證件', owner: '阿德', dueDate: '', important: false, done: true },
  ],
  links: [],
};
