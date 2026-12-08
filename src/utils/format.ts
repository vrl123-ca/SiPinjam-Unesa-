const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getTodayLocalDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function getDefaultDateTimeWindow(): {
  date: string;
  startDatetime: string;
  endDatetime: string;
} {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const startHour = Math.min(20, Math.max(7, now.getHours()));
  const endHour = Math.min(22, startHour + 2);
  return {
    date,
    startDatetime: `${date}T${pad(startHour)}:00`,
    endDatetime: `${date}T${pad(endHour)}:00`,
  };
}

export function getDayNameId(dateOrDatetime: string): string {
  const datePart = dateOrDatetime.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return '';
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return HARI_ID[dt.getDay()] ?? '';
}

export function formatIndonesianDate(dateOrDatetime: string): string {
  const datePart = dateOrDatetime.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return dateOrDatetime;
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = HARI_ID[dt.getDay()];
  const monthName = BULAN_ID[m - 1];
  return `${dayName}, ${d} ${monthName} ${y}`;
}

export function formatIndonesianDateTime(datetime: string): string {
  if (!datetime || datetime.length < 16) return datetime;
  const time = datetime.slice(11, 16).replace(':', '.');
  return `${formatIndonesianDate(datetime)} • ${time} WIB`;
}

export function formatRangeDisplay(start: string, end: string): string {
  if (!start || !end) return '-';
  const sDate = start.slice(0, 10);
  const eDate = end.slice(0, 10);
  const sTime = start.slice(11, 16).replace(':', '.');
  const eTime = end.slice(11, 16).replace(':', '.');
  if (sDate === eDate) {
    return `${formatIndonesianDate(start)} (${sTime} – ${eTime} WIB)`;
  }
  return `${formatIndonesianDateTime(start)} s.d. ${formatIndonesianDateTime(end)}`;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Menunggu Persetujuan':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Disetujui':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Sedang Dipinjam':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'Selesai':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Ditolak':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
