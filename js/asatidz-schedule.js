/**
 * asatidz-schedule.js - Jadwal Mengajar Asatidz & Kalkulator Rekap PPNU v2.3.0
 * Mencakup jadwal Ngaji Pagi (Bandongan, Sorogan Ma'a Tafsir, Al-Qur'an)
 * dan seluruh jadwal MDNU Putra & Putri (Senin - Ahad), plus rekap bulanan.
 */

(function (globalObj) {
  const DAY_KEYS = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
  const DAY_LABELS = {
    MINGGU: 'Ahad',
    SENIN: 'Senin',
    SELASA: 'Selasa',
    RABU: 'Rabu',
    KAMIS: 'Kamis',
    JUMAT: 'Jumat',
    SABTU: 'Sabtu',
  };

  const ASATIDZ_SESSIONS = {
    pagi: { key: 'pagi', short: 'Pagi', label: 'Ngaji Pagi (05:00 - 06:30 WIB)', order: 0 },
    sore: { key: 'sore', short: 'Sore', label: 'MDNU Sore (15:30 - 17:20 WIB)', order: 1 },
    jam1: { key: 'jam1', short: 'Jam 1', label: 'Jam 1 (18:50 - 19:40 WIB)', order: 2 },
    jam2: { key: 'jam2', short: 'Jam 2', label: 'Jam 2 (19:40 - 20:30 WIB)', order: 3 },
    jam3: { key: 'jam3', short: 'Jam 3', label: 'Jam 3 (21:10 - 22:00 WIB)', order: 4 },
  };

  const CLASS_PRIORITY = ['2UA', '1UA', '2WA', '1WA', '2AA', '2UB', '2WB', '1WB', 'ASRAMA', 'QURAN'];

  const SKIP_MASTER_TEACHERS = new Set([
    'Team Teaching',
    'Romo Yai (Kajian Umum)',
  ]);

  function slot(id, day, sesi, kelasCode, kelasLabel, mapel, teachers, opts = {}) {
    const isPutri = kelasCode.endsWith('B');
    return {
      id,
      day,
      sesi,
      kelompok: opts.kelompok || (isPutri ? 'Putri' : 'Putra'),
      kelasCode,
      kelasLabel,
      tipe: opts.tipe || 'regular',
      mapel,
      teachers: Array.isArray(teachers) ? teachers : [teachers],
      defaultBadal: opts.defaultBadal || '',
      active: true,
    };
  }

  const DEFAULT_SCHEDULE = [
    // ================= NGAJI PAGI (LIBUR JUMAT & AHAD) =================
    slot('SENIN_pagi_ASRAMA_bandongan', 'SENIN', 'pagi', 'ASRAMA', 'Bandongan Pagi', 'Ngaji Bandongan', ['Ust. Samito Manurung, M.S.I.'], { tipe: 'bandongan', kelompok: 'Putra' }),
    slot('SELASA_pagi_ASRAMA_bandongan', 'SELASA', 'pagi', 'ASRAMA', 'Bandongan Pagi', 'Ngaji Bandongan', ['Ust. Samito Manurung, M.S.I.'], { tipe: 'bandongan', kelompok: 'Putra' }),
    slot('RABU_pagi_ASRAMA_bandongan', 'RABU', 'pagi', 'ASRAMA', 'Bandongan Pagi', 'Ngaji Bandongan', ['Ust. Dr. Jeihan Ali A, M.E.I.'], { tipe: 'bandongan', kelompok: 'Putra' }),
    slot('KAMIS_pagi_ASRAMA_bandongan', 'KAMIS', 'pagi', 'ASRAMA', 'Bandongan Pagi', 'Ngaji Bandongan', ['Ust. Samito Manurung, M.S.I.'], { tipe: 'bandongan', kelompok: 'Putra' }),
    slot('SABTU_pagi_ASRAMA_bandongan', 'SABTU', 'pagi', 'ASRAMA', 'Bandongan Pagi', 'Ngaji Bandongan', ['Ust. Dr. Jeihan Ali A, M.E.I.'], { tipe: 'bandongan', kelompok: 'Putra' }),

    slot('SABTU_pagi_1UA_sorogan_tafsir', 'SABTU', 'pagi', '1UA', '1 Ulya A (2 Kelompok)', "Sorogan Ma'a Tafsir", ['Ust. Muh. Baihaqi, M.Ag.', 'Ust. M. Suwandi N.H., S.Ag.'], { tipe: 'sorogan', kelompok: 'Putra' }),

    slot('SENIN_pagi_QURAN', 'SENIN', 'pagi', 'QURAN', "Ngaji Qur'an Pagi", "Ngaji Al-Qur'an", ['Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Alfan'], { tipe: 'quran', kelompok: 'Putra' }),
    slot('SELASA_pagi_QURAN', 'SELASA', 'pagi', 'QURAN', "Ngaji Qur'an Pagi", "Ngaji Al-Qur'an", ['Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Alfan'], { tipe: 'quran', kelompok: 'Putra' }),
    slot('RABU_pagi_QURAN', 'RABU', 'pagi', 'QURAN', "Ngaji Qur'an Pagi", "Ngaji Al-Qur'an", ['Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Alfan'], { tipe: 'quran', kelompok: 'Putra' }),
    slot('KAMIS_pagi_QURAN', 'KAMIS', 'pagi', 'QURAN', "Ngaji Qur'an Pagi", "Ngaji Al-Qur'an", ['Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Alfan'], { tipe: 'quran', kelompok: 'Putra' }),
    slot('SABTU_pagi_QURAN', 'SABTU', 'pagi', 'QURAN', "Ngaji Qur'an Pagi", "Ngaji Al-Qur'an", ['Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Alfan'], { tipe: 'quran', kelompok: 'Putra' }),

    // ================= MINGGU (AHAD / MALAM SENIN) =================
    slot('MINGGU_jam1_2UA', 'MINGGU', 'jam1', '2UA', '2 Ulya A', 'Ilmu Mantiq', ['Ust. Aziz Anwar Fachrudin, M.A.']),
    slot('MINGGU_jam2_2UA', 'MINGGU', 'jam2', '2UA', '2 Ulya A', 'Fiqih Munakahat', ['Ust. Munasir Asfar, S.Nu.']),
    slot('MINGGU_jam3_2UA', 'MINGGU', 'jam3', '2UA', '2 Ulya A', 'Syarah Burdah', ['Ust. Bahrun Najja, M.Hum.']),

    slot('MINGGU_jam1_2UB', 'MINGGU', 'jam1', '2UB', '2 Ulya B', 'Fiqih Munakahat', ['Ust. Munasir Asfar, S.Nu.']),
    slot('MINGGU_jam2_2UB', 'MINGGU', 'jam2', '2UB', '2 Ulya B', 'Sorogan', ['Ust. M. Mahsus, M.Pd.'], { tipe: 'sorogan' }),

    slot('MINGGU_sore_1UA', 'MINGGU', 'sore', '1UA', '1 Ulya A', 'Qawaid Fiqih', ['Ust. Dr. Muh Hasyim AH, M.Hum.']),
    slot('MINGGU_jam1_1UA', 'MINGGU', 'jam1', '1UA', '1 Ulya A', 'Sorogan', ['Ust. Farhan Yasin, S.H.', 'Ust. Wahyu Al-Hadi, S.Pd.', 'Ust. Nur Wahid, S.Hum.', 'Ust. Ardzan Huda, S.Nu.'], { tipe: 'sorogan' }),
    slot('MINGGU_jam2_1UA', 'MINGGU', 'jam2', '1UA', '1 Ulya A', 'Tasawuf', ['Ust. Ahmad Muwaffiq, S.Hum.']),
    slot('MINGGU_jam3_1UA', 'MINGGU', 'jam3', '1UA', '1 Ulya A (2 Kelompok)', "Sorogan Ma'a Tafsir", ['Ust. Muh. Baihaqi, M.Ag.', 'Ust. M. Suwandi N.H., S.Ag.'], { tipe: 'sorogan' }),

    slot('MINGGU_jam1_2WA', 'MINGGU', 'jam1', '2WA', '2 Wustho A', 'Balaghah', ['Ust. Bahrun Najja, M.Hum.']),
    slot('MINGGU_jam2_2WA', 'MINGGU', 'jam2', '2WA', '2 Wustho A', 'Ulumul Quran', ['Ust. A. Salman Hadi, S.Ag.']),
    slot('MINGGU_jam3_2WA', 'MINGGU', 'jam3', '2WA', '2 Wustho A', 'Sorogan', ['Ust. Ikhsan Tohiron, S.Hum.', 'Ust. Manshur Hamid B., M.T.', 'Ust. Umar Hasan, S.T.'], { tipe: 'sorogan' }),

    slot('MINGGU_jam1_2WB', 'MINGGU', 'jam1', '2WB', '2 Wustho B', 'Sorogan', ['Ustz. Aqilah Izzati, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. Bahrun Najja, M.Hum.' }),
    slot('MINGGU_jam2_2WB', 'MINGGU', 'jam2', '2WB', '2 Wustho B', 'Ulumul Quran', ['Ustz. Fatna Susan Sindarus, S.Hut., M.Sc.']),

    slot('MINGGU_jam1_1WA', 'MINGGU', 'jam1', '1WA', '1 Wustho A', 'Fiqih', ['Ust. Akhmad Sultoni, S.Si., M.Sc.']),
    slot('MINGGU_jam2_1WA', 'MINGGU', 'jam2', '1WA', '1 Wustho A', 'Shorof', ['Ust. Muhammad Rikza Al-Umami, S.Sos.']),
    slot('MINGGU_jam3_1WA', 'MINGGU', 'jam3', '1WA', '1 Wustho A', 'Sorogan', ['Ust. Ahmad Syarifuddin, S.Nu.', 'Ust. M. Quraisy Nurrahman, S.Nu.', 'Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Laduna Ilman, S.Nu.'], { tipe: 'sorogan' }),

    slot('MINGGU_jam1_1WB', 'MINGGU', 'jam1', '1WB', '1 Wustho B', 'Fiqih', ['Ustz. Iffah Mazkuroh']),
    slot('MINGGU_jam2_1WB', 'MINGGU', 'jam2', '1WB', '1 Wustho B', 'Fiqih', ['Ustz. Iffah Mazkuroh']),

    slot('MINGGU_jam1_2AA', 'MINGGU', 'jam1', '2AA', '2 Awaliyah', 'Praktek Nahwu Shorof', ['Ust. Zakifaha Izzul Haq, S.Hum.']),
    slot('MINGGU_jam2_2AA', 'MINGGU', 'jam2', '2AA', '2 Awaliyah', 'Fiqih', ['Ust. Ibnul Mubarok, S.E.']),
    slot('MINGGU_jam3_2AA', 'MINGGU', 'jam3', '2AA', '2 Awaliyah', 'Fiqih', ['Ust. Ibnul Mubarok, S.E.']),

    // ================= SENIN =================
    slot('SENIN_jam1_2UA', 'SENIN', 'jam1', '2UA', '2 Ulya A', 'Hadis Ahkam', ['Ust. Mufti Mabarun, S.Ag.']),
    slot('SENIN_jam2_2UA', 'SENIN', 'jam2', '2UA', '2 Ulya A', 'Sorogan', ['Ust. Adriek Noor Maftuhie, S.Hum.', 'Ust. Ardzan Huda, S.Nu.', 'Ust. Fikrin Nadzif, S.Pd.'], { tipe: 'sorogan' }),
    slot('SENIN_jam3_2UA', 'SENIN', 'jam3', '2UA', '2 Ulya A', 'Kubro Al-Yaqiniyat', ['Ust. M. Suwandi N.H., S.Ag.']),

    slot('SENIN_jam1_2UB', 'SENIN', 'jam1', '2UB', '2 Ulya B', 'Hadis Ahkam', ['Ust. Ahmad Subhan Yazid, M.Cs.']),
    slot('SENIN_jam2_2UB', 'SENIN', 'jam2', '2UB', '2 Ulya B', 'Musyawarah', ['Ust. Nur Ahmad El-Aufa, M.Pd.']),

    slot('SENIN_jam1_1UA', 'SENIN', 'jam1', '1UA', '1 Ulya A', 'Tafsir', ['Ust. M. Suwandi N.H., S.Ag.']),
    slot('SENIN_jam2_1UA', 'SENIN', 'jam2', '1UA', '1 Ulya A', 'Ushul Fiqh', ['Ust. Samito Manurung, M.S.I.']),
    slot('SENIN_jam3_1UA', 'SENIN', 'jam3', '1UA', '1 Ulya A', 'Kubro Al-Yaqiniyat', ['Ust. M. Suwandi N.H., S.Ag.']),

    slot('SENIN_jam1_2WA', 'SENIN', 'jam1', '2WA', '2 Wustho A', 'Balaghah', ['Ust. Bahrun Najja, M.Hum.']),
    slot('SENIN_jam2_2WA', 'SENIN', 'jam2', '2WA', '2 Wustho A', 'Fikih Fathul Qarib', ['Ust. Azka Kafa, S.H.']),
    slot('SENIN_jam3_2WA', 'SENIN', 'jam3', '2WA', '2 Wustho A', 'Sorogan', ['Ust. Umar Hasan, S.T.', 'Ust. Ikhsan Tohiron, S.Hum.', 'Ust. Manshur Hamid B., M.T.'], { tipe: 'sorogan' }),

    slot('SENIN_jam1_2WB', 'SENIN', 'jam1', '2WB', '2 Wustho B', 'Nahwu', ['Ust. Fikrin Nadzif, S.Pd.']),
    slot('SENIN_jam2_2WB', 'SENIN', 'jam2', '2WB', '2 Wustho B', 'Sorogan', ['Ustz. Aqilah Izzati, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. Bahrun Najja, M.Hum.' }),

    slot('SENIN_jam1_1WA', 'SENIN', 'jam1', '1WA', '1 Wustho A', 'Aqidah', ['Ust. Samito Manurung, M.S.I.']),
    slot('SENIN_jam2_1WA', 'SENIN', 'jam2', '1WA', '1 Wustho A', 'Shorof', ['Ust. Muhammad Rikza Al-Umami, S.Sos.']),
    slot('SENIN_jam3_1WA', 'SENIN', 'jam3', '1WA', '1 Wustho A', 'Sorogan', ['Ust. Ahmad Syarifuddin, S.Nu.', 'Ust. M. Quraisy Nurrahman, S.Nu.', 'Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Laduna Ilman, S.Nu.'], { tipe: 'sorogan' }),

    slot('SENIN_jam1_1WB', 'SENIN', 'jam1', '1WB', '1 Wustho B', 'Nahwu', ['Ustz. Dwi Indah, S.Nu.'], { defaultBadal: 'Ust. Anam Mutholib, S.Sos.' }),
    slot('SENIN_jam2_1WB', 'SENIN', 'jam2', '1WB', '1 Wustho B', 'Siroh', ['Ust. Ahmad Subhan Yazid, M.Cs.']),

    slot('SENIN_jam1_2AA', 'SENIN', 'jam1', '2AA', '2 Awaliyah', 'Aqidah', ['Ust. Raju Sanjani Sihombing, S.Pd., M.Pd., Gr']),
    slot('SENIN_jam2_2AA', 'SENIN', 'jam2', '2AA', '2 Awaliyah', 'Aqidah', ['Ust. Raju Sanjani Sihombing, S.Pd., M.Pd., Gr']),
    slot('SENIN_jam3_2AA', 'SENIN', 'jam3', '2AA', '2 Awaliyah', 'Nahwu Materi', ['Ust. Muhammad Adib Darmawan, M.H.']),

    // ================= SELASA =================
    slot('SELASA_jam1_2UA', 'SELASA', 'jam1', '2UA', '2 Ulya A', 'Sorogan', ['Ust. Adriek Noor Maftuhie, S.Hum.', 'Ust. Ardzan Huda, S.Nu.', 'Ust. Fikrin Nadzif, S.Pd.'], { tipe: 'sorogan' }),
    slot('SELASA_jam2_2UA', 'SELASA', 'jam2', '2UA', '2 Ulya A', 'Fiqih Faraidh', ["Ust. Kholis Asy'ari, S.Ag."]),
    slot('SELASA_jam3_2UA', 'SELASA', 'jam3', '2UA', '2 Ulya A', 'Abi Jamroh', ['Ust. S Ahmad Syarif, S.Nu.']),

    slot('SELASA_jam1_2UB', 'SELASA', 'jam1', '2UB', '2 Ulya B', 'Ilmu Mantiq', ['Ust. Syamsul Anam, M.A.']),
    slot('SELASA_jam2_2UB', 'SELASA', 'jam2', '2UB', '2 Ulya B', 'Tasawuf', ['Ust. Wagiyo, M.Pd.']),

    slot('SELASA_jam1_1UA', 'SELASA', 'jam1', '1UA', '1 Ulya A', 'Tafsir', ['Ust. M. Suwandi N.H., S.Ag.']),
    slot('SELASA_jam2_1UA', 'SELASA', 'jam2', '1UA', '1 Ulya A', 'Sorogan', ['Ust. Farhan Yasin, S.H.', 'Ust. Wahyu Al-Hadi, S.Pd.', 'Ust. Nur Wahid, S.Hum.', 'Ust. Ardzan Huda, S.Nu.'], { tipe: 'sorogan' }),
    slot('SELASA_jam3_1UA', 'SELASA', 'jam3', '1UA', '1 Ulya A', 'Abi Jamroh', ['Ust. S Ahmad Syarif, S.Nu.']),

    slot('SELASA_jam1_2WA', 'SELASA', 'jam1', '2WA', '2 Wustho A', 'Fiqih Thaharah dan Shalat', ['Ust. Anam Mutholib, S.Sos.']),
    slot('SELASA_jam2_2WA', 'SELASA', 'jam2', '2WA', '2 Wustho A', 'Fikih Fathul Qarib', ['Ust. Azka Kafa, S.H.']),
    slot('SELASA_jam3_2WA', 'SELASA', 'jam3', '2WA', '2 Wustho A', 'Sorogan', ['Ust. Umar Hasan, S.T.', 'Ust. Ikhsan Tohiron, S.Hum.', 'Ust. Manshur Hamid B., M.T.'], { tipe: 'sorogan' }),

    slot('SELASA_jam1_2WB', 'SELASA', 'jam1', '2WB', '2 Wustho B', 'Fiqih Thaharah dan Shalat', ['Ustz. Iffah Mazkuroh']),
    slot('SELASA_jam2_2WB', 'SELASA', 'jam2', '2WB', '2 Wustho B', 'Aqidah', ['Ust. Idrus Sugianto, S.H.I.']),

    slot('SELASA_jam1_1WA', 'SELASA', 'jam1', '1WA', '1 Wustho A', 'Akhlak', ['Ust. A. Daris Musthofa, M.S.I.']),
    slot('SELASA_jam2_1WA', 'SELASA', 'jam2', '1WA', '1 Wustho A', 'Aqidah', ['Ust. Samito Manurung, M.S.I.']),
    slot('SELASA_jam3_1WA', 'SELASA', 'jam3', '1WA', '1 Wustho A', 'Sorogan', ['Ust. Ahmad Syarifuddin, S.Nu.', 'Ust. M. Quraisy Nurrahman, S.Nu.', 'Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Laduna Ilman, S.Nu.'], { tipe: 'sorogan' }),

    slot('SELASA_jam1_1WB', 'SELASA', 'jam1', '1WB', '1 Wustho B', 'Aqidah', ['Ust. Idrus Sugianto, S.H.I.']),
    slot('SELASA_jam2_1WB', 'SELASA', 'jam2', '1WB', '1 Wustho B', 'Akhlak', ['Ust. A. Daris Musthofa, M.S.I.']),

    slot('SELASA_jam1_2AA', 'SELASA', 'jam1', '2AA', '2 Awaliyah', 'Akhlak', ['Ust. Drs. Muhtarom']),
    slot('SELASA_jam2_2AA', 'SELASA', 'jam2', '2AA', '2 Awaliyah', 'Akhlak', ['Ust. Drs. Muhtarom']),
    slot('SELASA_jam3_2AA', 'SELASA', 'jam3', '2AA', '2 Awaliyah', 'Fiqih', ['Ust. Ibnul Mubarok, S.E.']),

    // ================= RABU =================
    slot('RABU_jam1_2UA', 'RABU', 'jam1', '2UA', '2 Ulya A', 'Fiqih Faraidh', ["Ust. Kholis Asy'ari, S.Ag."]),
    slot('RABU_jam2_2UA', 'RABU', 'jam2', '2UA', '2 Ulya A', 'Tafsir Ayat Al-Ahkam', ['Ust. M. Suwandi N.H., S.Ag.']),
    slot('RABU_jam3_2UA', 'RABU', 'jam3', '2UA', '2 Ulya A', "Fathul Mu'in", ['Ust. Muh. Baihaqi, M.Ag.']),

    slot('RABU_jam1_2UB', 'RABU', 'jam1', '2UB', '2 Ulya B', 'Aswaja', ['Ust. S Ahmad Syarif, S.Nu.']),
    slot('RABU_jam2_2UB', 'RABU', 'jam2', '2UB', '2 Ulya B', 'Sorogan', ['Ust. M. Mahsus, M.Pd.'], { tipe: 'sorogan' }),

    slot('RABU_jam1_1UA', 'RABU', 'jam1', '1UA', '1 Ulya A', 'Fiqih Zakat, Puasa, dan Haji', ['Ust. Agus Azmi Muhammad, Lc.']),
    slot('RABU_jam2_1UA', 'RABU', 'jam2', '1UA', '1 Ulya A', 'Fiqih Zakat, Puasa, dan Haji', ['Ust. Agus Azmi Muhammad, Lc.']),
    slot('RABU_jam3_1UA', 'RABU', 'jam3', '1UA', '1 Ulya A', "Fathul Mu'in", ['Ust. Muh. Baihaqi, M.Ag.']),

    slot('RABU_jam1_2WA', 'RABU', 'jam1', '2WA', '2 Wustho A', 'Nahwu', ['Ust. Ainun Najib, S.Hum.']),
    slot('RABU_jam2_2WA', 'RABU', 'jam2', '2WA', '2 Wustho A', 'Nahwu', ['Ust. Ainun Najib, S.Hum.']),
    slot('RABU_jam3_2WA', 'RABU', 'jam3', '2WA', '2 Wustho A', 'Sorogan', ['Ust. Umar Hasan, S.T.', 'Ust. Ikhsan Tohiron, S.Hum.', 'Ust. Manshur Hamid B., M.T.'], { tipe: 'sorogan' }),

    slot('RABU_jam1_2WB', 'RABU', 'jam1', '2WB', '2 Wustho B', 'Nahwu', ['Ust. Fikrin Nadzif, S.Pd.']),
    slot('RABU_jam2_2WB', 'RABU', 'jam2', '2WB', '2 Wustho B', 'Sorogan', ['Ustz. Aqilah Izzati, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. Bahrun Najja, M.Hum.' }),

    slot('RABU_jam1_1WA', 'RABU', 'jam1', '1WA', '1 Wustho A', 'Siroh', ['Ust. Nisfi Maghfurin, S.Nu.']),
    slot('RABU_jam2_1WA', 'RABU', 'jam2', '1WA', '1 Wustho A', 'Nahwu', ['Ust. Nuzula Nailul Faiz, S.Sos.']),
    slot('RABU_jam3_1WA', 'RABU', 'jam3', '1WA', '1 Wustho A', 'Sorogan', ['Ust. Ahmad Syarifuddin, S.Nu.', 'Ust. M. Quraisy Nurrahman, S.Nu.', 'Ust. M. Shidiq Nugroho, S.Nu.', 'Ust. Laduna Ilman, S.Nu.'], { tipe: 'sorogan' }),

    slot('RABU_jam1_1WB', 'RABU', 'jam1', '1WB', '1 Wustho B', 'Nahwu', ['Ustz. Dwi Indah, S.Nu.'], { defaultBadal: 'Ust. Anam Mutholib, S.Sos.' }),
    slot('RABU_jam2_1WB', 'RABU', 'jam2', '1WB', '1 Wustho B', 'Sorogan Fiqih', ['Ustz. Rara Nur Izza Aulia, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. M. Mahsus, M.Pd.' }),

    slot('RABU_jam1_2AA', 'RABU', 'jam1', '2AA', '2 Awaliyah', 'Shorof Materi', ['Ust. Aldha Bayu, S.Hum.']),
    slot('RABU_jam2_2AA', 'RABU', 'jam2', '2AA', '2 Awaliyah', 'Shorof Materi', ['Ust. Aldha Bayu, S.Hum.']),
    slot('RABU_jam3_2AA', 'RABU', 'jam3', '2AA', '2 Awaliyah', 'Praktek Nahwu Shorof', ['Ust. Zakifaha Izzul Haq, S.Hum.']),

    // ================= KAMIS (MDNU MALAM LIBUR - PAGI & SORE 2WA) =================
    slot('KAMIS_sore_2WA', 'KAMIS', 'sore', '2WA', '2 Wustho A', 'Aqidah', ['Ust. Aziz Bulqis, S.T.']),

    // ================= JUMAT =================
    slot('JUMAT_jam1_2UA', 'JUMAT', 'jam1', '2UA', '2 Ulya A', 'Aswaja', ['Ust. S Ahmad Syarif, S.Nu.']),
    slot('JUMAT_jam2_2UA', 'JUMAT', 'jam2', '2UA', '2 Ulya A', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),
    slot('JUMAT_jam3_2UA', 'JUMAT', 'jam3', '2UA', '2 Ulya A', 'Fiqih Muamalah', ['Ust. Dr. Jeihan Ali A, M.E.I.']),

    slot('JUMAT_jam1_2UB', 'JUMAT', 'jam1', '2UB', '2 Ulya B', 'Fiqih Muamalah', ['Ust. Dr. Jeihan Ali A, M.E.I.']),
    slot('JUMAT_jam2_2UB', 'JUMAT', 'jam2', '2UB', '2 Ulya B', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),

    slot('JUMAT_jam1_1UA', 'JUMAT', 'jam1', '1UA', '1 Ulya A', 'Ushul Fiqh', ['Ust. Samito Manurung, M.S.I.']),
    slot('JUMAT_jam2_1UA', 'JUMAT', 'jam2', '1UA', '1 Ulya A', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),
    slot('JUMAT_jam3_1UA', 'JUMAT', 'jam3', '1UA', '1 Ulya A', "Fiqih Ath'imah wa Dzabaih", ['Ust. Muh. Baihaqi, M.Ag.']),

    slot('JUMAT_jam1_2WA', 'JUMAT', 'jam1', '2WA', '2 Wustho A', 'Ulumul Hadis', ['Ust. Aris M Syadzili, S.Th.I.']),
    slot('JUMAT_jam2_2WA', 'JUMAT', 'jam2', '2WA', '2 Wustho A', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),
    slot('JUMAT_jam3_2WA', 'JUMAT', 'jam3', '2WA', '2 Wustho A', "Ulumul Qur'an", ['Ust. A. Salman Hadi, S.Ag.']),

    slot('JUMAT_jam1_2WB', 'JUMAT', 'jam1', '2WB', '2 Wustho B', 'Ulumul Hadis', ['Ust. Wahid Nur Hasyim, M.Pd.']),
    slot('JUMAT_jam2_2WB', 'JUMAT', 'jam2', '2WB', '2 Wustho B', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),

    slot('JUMAT_jam1_1WA', 'JUMAT', 'jam1', '1WA', '1 Wustho A', 'Shorof', ['Ust. Muhammad Rikza Al-Umami, S.Sos.']),
    slot('JUMAT_jam2_1WA', 'JUMAT', 'jam2', '1WA', '1 Wustho A', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),
    slot('JUMAT_jam3_1WA', 'JUMAT', 'jam3', '1WA', '1 Wustho A', 'Nahwu', ['Ust. Nuzula Nailul Faiz, S.Sos.']),

    slot('JUMAT_jam1_1WB', 'JUMAT', 'jam1', '1WB', '1 Wustho B', 'Sorogan Fiqih', ['Ustz. Rara Nur Izza Aulia, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. M. Mahsus, M.Pd.' }),
    slot('JUMAT_jam2_1WB', 'JUMAT', 'jam2', '1WB', '1 Wustho B', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),

    slot('JUMAT_jam1_2AA', 'JUMAT', 'jam1', '2AA', '2 Awaliyah', 'Nahwu Materi', ['Ust. Muhammad Adib Darmawan, M.H.']),
    slot('JUMAT_jam2_2AA', 'JUMAT', 'jam2', '2AA', '2 Awaliyah', 'Kajian Kitab Bukhori & Hikam', ['Romo Yai (Kajian Umum)']),
    slot('JUMAT_jam3_2AA', 'JUMAT', 'jam3', '2AA', '2 Awaliyah', 'Nahwu Materi', ['Ust. Muhammad Adib Darmawan, M.H.']),

    // ================= SABTU =================
    slot('SABTU_jam1_2UA', 'SABTU', 'jam1', '2UA', '2 Ulya A', 'Tasawuf', ['Ust. Ahmad Muwaffiq, S.Hum.']),
    slot('SABTU_jam2_2UA', 'SABTU', 'jam2', '2UA', '2 Ulya A', "Tadrib ad-Da'wah wa ar-Risalah", ['Team Teaching']),
    slot('SABTU_jam3_2UA', 'SABTU', 'jam3', '2UA', '2 Ulya A', 'Musyawarah', ['Ust. Muh. Baihaqi, M.Ag.']),

    slot('SABTU_jam1_2UB', 'SABTU', 'jam1', '2UB', '2 Ulya B', 'Tafsir Ayat Al-Ahkam', ['Ust. Ahmad Anis Abdullah, M.Sc.']),
    slot('SABTU_jam2_2UB', 'SABTU', 'jam2', '2UB', '2 Ulya B', "Tadrib ad-Da'wah wa ar-Risalah", ['Team Teaching']),

    slot('SABTU_sore_1UA', 'SABTU', 'sore', '1UA', '1 Ulya A', 'Hadis', ['Ust. Agus Haqy Muhammad, Lc.']),
    slot('SABTU_jam1_1UA', 'SABTU', 'jam1', '1UA', '1 Ulya A', 'Fiqih Shirah', ['Ust. Azhariansyah, M.Pd., M.A.']),
    slot('SABTU_jam2_1UA', 'SABTU', 'jam2', '1UA', '1 Ulya A', 'Fiqih Shirah', ['Ust. Azhariansyah, M.Pd., M.A.']),
    slot('SABTU_jam3_1UA', 'SABTU', 'jam3', '1UA', '1 Ulya A', 'Musyawarah', ['Ust. Khanan Auladi, M.Pd.']),

    slot('SABTU_jam1_2WA', 'SABTU', 'jam1', '2WA', '2 Wustho A', 'Ushul Fiqh', ["Ust. Miftahur Rofi', S.Ag., M.Ag."]),
    slot('SABTU_jam2_2WA', 'SABTU', 'jam2', '2WA', '2 Wustho A', 'Ushul Fiqh', ["Ust. Miftahur Rofi', S.Ag., M.Ag."]),
    slot('SABTU_jam3_2WA', 'SABTU', 'jam3', '2WA', '2 Wustho A', 'Musyawarah', ['Ust. Muchtar Bahtiar, M.Pd.']),

    slot('SABTU_jam1_2WB', 'SABTU', 'jam1', '2WB', '2 Wustho B', 'Sorogan', ['Ustz. Aqilah Izzati, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. Bahrun Najja, M.Hum.' }),
    slot('SABTU_jam2_2WB', 'SABTU', 'jam2', '2WB', '2 Wustho B', 'Musyawarah', ['Ust. Rifky Nur Himawan, M.H.']),

    slot('SABTU_jam1_1WA', 'SABTU', 'jam1', '1WA', '1 Wustho A', 'Fiqih', ['Ust. Akhmad Sultoni, S.Si., M.Sc.']),
    slot('SABTU_jam2_1WA', 'SABTU', 'jam2', '1WA', '1 Wustho A', 'Fiqih', ['Ust. Akhmad Sultoni, S.Si., M.Sc.']),
    slot('SABTU_jam3_1WA', 'SABTU', 'jam3', '1WA', '1 Wustho A', 'Nahwu', ['Ust. Nuzula Nailul Faiz, S.Sos.']),

    slot('SABTU_jam1_1WB', 'SABTU', 'jam1', '1WB', '1 Wustho B', 'Shorof', ['Ust. Rifky Nur Himawan, M.H.']),
    slot('SABTU_jam2_1WB', 'SABTU', 'jam2', '1WB', '1 Wustho B', 'Sorogan Fiqih', ['Ustz. Rara Nur Izza Aulia, S.Nu.'], { tipe: 'sorogan', defaultBadal: 'Ust. M. Mahsus, M.Pd.' }),

    slot('SABTU_jam1_2AA', 'SABTU', 'jam1', '2AA', '2 Awaliyah', 'Shorof Materi', ['Ust. Aldha Bayu, S.Hum.']),
    slot('SABTU_jam2_2AA', 'SABTU', 'jam2', '2AA', '2 Awaliyah', 'Praktek Nahwu Shorof', ['Ust. Zakifaha Izzul Haq, S.Hum.']),
    slot('SABTU_jam3_2AA', 'SABTU', 'jam3', '2AA', '2 Awaliyah', "Imla'-Pegon", ['Ust. Wahid Hidayat, S.Hum.']),
  ];

  function normalizeName(name) {
    return String(name || '').replace(/\s+/g, ' ').trim();
  }

  function cloneSlot(s) {
    return {
      ...s,
      teachers: Array.isArray(s.teachers) ? s.teachers.map(normalizeName).filter(Boolean) : [],
    };
  }

  function getDayKeyFromISO(dateISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return 'SENIN';
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return DAY_KEYS[dt.getUTCDay()];
  }

  function getMergedSchedule(cloudScheduleMap = {}) {
    const map = {};
    DEFAULT_SCHEDULE.forEach(s => {
      map[s.id] = cloneSlot(s);
    });

    if (cloudScheduleMap && typeof cloudScheduleMap === 'object') {
      Object.keys(cloudScheduleMap).forEach(id => {
        const ovr = cloudScheduleMap[id];
        if (!ovr || ovr.deleted === true || ovr.active === false) {
          delete map[id];
          return;
        }
        const teachers = Array.isArray(ovr.teachers)
          ? ovr.teachers.map(normalizeName).filter(Boolean)
          : String(ovr.teachers || '').split(/[\n,;]+/).map(normalizeName).filter(Boolean);
        map[id] = {
          id,
          day: String(ovr.day || (map[id] && map[id].day) || 'SENIN').toUpperCase(),
          sesi: String(ovr.sesi || (map[id] && map[id].sesi) || 'jam1'),
          kelompok: ovr.kelompok || (map[id] && map[id].kelompok) || 'Putra',
          kelasCode: String(ovr.kelasCode || (map[id] && map[id].kelasCode) || 'OTHER').toUpperCase(),
          kelasLabel: ovr.kelasLabel || (map[id] && map[id].kelasLabel) || ovr.kelasCode || '-',
          tipe: ovr.tipe || (map[id] && map[id].tipe) || 'regular',
          mapel: ovr.mapel || (map[id] && map[id].mapel) || '-',
          teachers: teachers.length ? teachers : ((map[id] && map[id].teachers) || []),
          defaultBadal: ovr.defaultBadal !== undefined ? normalizeName(ovr.defaultBadal) : ((map[id] && map[id].defaultBadal) || ''),
          active: true,
        };
      });
    }

    return Object.values(map).filter(s => s && s.active !== false && Array.isArray(s.teachers) && s.teachers.length > 0);
  }

  function getMergedMasterTeachers(cloudTeachersMap = {}, mergedSchedule = []) {
    const set = new Set();
    (mergedSchedule || []).forEach(s => {
      (s.teachers || []).forEach(t => {
        const n = normalizeName(t);
        if (n && !SKIP_MASTER_TEACHERS.has(n)) set.add(n);
      });
      if (s.defaultBadal) {
        const b = normalizeName(s.defaultBadal);
        if (b && !SKIP_MASTER_TEACHERS.has(b)) set.add(b);
      }
    });

    if (cloudTeachersMap && typeof cloudTeachersMap === 'object') {
      Object.values(cloudTeachersMap).forEach(val => {
        const n = normalizeName(typeof val === 'object' && val ? val.nama : val);
        if (n) set.add(n);
      });
    }

    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }

  function getScheduleForDate(dateISO, mergedSchedule = DEFAULT_SCHEDULE, { kelompok = 'all', sesi = 'all' } = {}) {
    const dayKey = getDayKeyFromISO(dateISO);
    const list = (mergedSchedule || []).filter(s => {
      if (s.day !== dayKey) return false;
      if (kelompok !== 'all' && s.kelompok !== kelompok) return false;
      if (sesi !== 'all' && s.sesi !== sesi) return false;
      return true;
    });

    list.sort((a, b) => {
      const oa = (ASATIDZ_SESSIONS[a.sesi] && ASATIDZ_SESSIONS[a.sesi].order !== undefined) ? ASATIDZ_SESSIONS[a.sesi].order : 99;
      const ob = (ASATIDZ_SESSIONS[b.sesi] && ASATIDZ_SESSIONS[b.sesi].order !== undefined) ? ASATIDZ_SESSIONS[b.sesi].order : 99;
      if (oa !== ob) return oa - ob;
      const ca = CLASS_PRIORITY.indexOf(a.kelasCode);
      const cb = CLASS_PRIORITY.indexOf(b.kelasCode);
      const pa = ca === -1 ? 99 : ca;
      const pb = cb === -1 ? 99 : cb;
      if (pa !== pb) return pa - pb;
      return String(a.id).localeCompare(String(b.id));
    });

    return list;
  }

  function expandSlotEntries(slotObj) {
    if (!slotObj || !Array.isArray(slotObj.teachers)) return [];
    return slotObj.teachers.map((teacherName, idx) => ({
      entryKey: `${slotObj.id}__t${idx}`,
      teacherIndex: idx,
      teacherName: normalizeName(teacherName),
      slot: slotObj,
    }));
  }

  function mapAsatidzSessionToSantriCheck(sesi, kelasCode) {
    const putraClasses = ['1UA', '2UA', '1WA', '2WA', '2AA'];
    const putriClasses = ['2UB', '2WB', '1WB'];
    const kCode = String(kelasCode || '').toUpperCase().trim();
    if (sesi === 'pagi' && (kCode === 'ASRAMA' || kCode === 'QURAN')) {
      return { cat: 'asrama', sess: 'subuh', anyPutraClass: true };
    }
    if (putriClasses.includes(kCode)) {
      if (sesi === 'jam1') return { cat: 'mdnu', sess: 'pel1' };
      if (sesi === 'jam2') return { cat: 'mdnu', sess: 'pel2' };
      return null;
    }
    if (!putraClasses.includes(kCode)) return null;
    if (sesi === 'pagi') return { cat: 'asrama', sess: 'subuh' };
    if (sesi === 'sore') return { cat: 'mdnu', sess: 'sore' };
    if (sesi === 'jam1') return { cat: 'mdnu', sess: 'pel1' };
    if (sesi === 'jam2') return { cat: 'mdnu', sess: 'pel2' };
    if (sesi === 'jam3') return { cat: 'mdnu', sess: 'pel3' };
    return null;
  }

  function ensureRecapRow(rowsMap, name) {
    const clean = normalizeName(name);
    if (!clean) return null;
    if (!rowsMap[clean]) {
      rowsMap[clean] = {
        nama: clean,
        hadirPagi: 0,
        hadirReguler: 0,
        hadirSorogan: 0,
        sebagaiBadal: 0,
        totalMengajar: 0,
        digantikan: 0,
        izin: 0,
        kosong: 0,
      };
    }
    return rowsMap[clean];
  }

  function computeMonthlyRecap({ monthFilter = 'all', kelompokFilter = 'all', asatidzMatrix = {}, mergedSchedule = DEFAULT_SCHEDULE, masterTeachers = [] } = {}) {
    const rowsMap = {};
    const slotById = {};
    const teacherKelompokMap = {};
    (mergedSchedule || []).forEach(s => {
      slotById[s.id] = s;
      const kel = s.kelompok || 'Putra';
      (s.teachers || []).forEach(t => {
        const tn = normalizeName(t);
        if (!tn) return;
        if (!teacherKelompokMap[tn]) teacherKelompokMap[tn] = new Set();
        teacherKelompokMap[tn].add(kel);
      });
    });

    (masterTeachers || []).forEach(t => {
      const clean = normalizeName(t);
      if (!clean || SKIP_MASTER_TEACHERS.has(clean)) return;
      if (kelompokFilter !== 'all') {
        const kSet = teacherKelompokMap[clean];
        if (!kSet || !kSet.has(kelompokFilter)) return;
      }
      ensureRecapRow(rowsMap, clean);
    });

    const dates = Object.keys(asatidzMatrix || {}).sort();
    dates.forEach(dateISO => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return;
      if (monthFilter !== 'all' && dateISO.slice(0, 7) !== monthFilter) return;

      const dayEntries = asatidzMatrix[dateISO] || {};
      Object.keys(dayEntries).forEach(entryKey => {
        const rec = dayEntries[entryKey];
        if (!rec || !rec.status) return;

        const baseSlotId = rec.slotId || entryKey.replace(/__t\d+$/, '');
        const slotObj = slotById[baseSlotId] || null;
        const kelompok = rec.kelompok || (slotObj && slotObj.kelompok) || 'Putra';
        if (kelompokFilter !== 'all' && kelompok !== kelompokFilter) return;

        const sesi = rec.sesi || (slotObj && slotObj.sesi) || 'jam1';
        const tipe = rec.tipe || (slotObj && slotObj.tipe) || 'regular';
        const teacherName = normalizeName(rec.teacherName || (slotObj && slotObj.teachers && slotObj.teachers[0]) || '');
        if (!teacherName || SKIP_MASTER_TEACHERS.has(teacherName)) return;

        const st = String(rec.status).toUpperCase().trim();
        const row = ensureRecapRow(rowsMap, teacherName);
        if (!row) return;

        if (st === 'H') {
          if (sesi === 'pagi') row.hadirPagi++;
          else if (tipe === 'sorogan') row.hadirSorogan++;
          else row.hadirReguler++;
          row.totalMengajar++;
        } else if (st === 'B') {
          row.digantikan++;
          const badalName = normalizeName(rec.badalName || '');
          if (badalName && !SKIP_MASTER_TEACHERS.has(badalName)) {
            const bRow = ensureRecapRow(rowsMap, badalName);
            if (bRow) {
              bRow.sebagaiBadal++;
              bRow.totalMengajar++;
            }
          }
        } else if (st === 'I') {
          row.izin++;
        } else if (st === 'K') {
          row.kosong++;
        }
      });
    });

    const rows = Object.values(rowsMap).sort((a, b) => {
      if (b.totalMengajar !== a.totalMengajar) return b.totalMengajar - a.totalMengajar;
      return a.nama.localeCompare(b.nama, 'id');
    });

    const totals = rows.reduce((acc, r) => {
      acc.hadirPagi += r.hadirPagi;
      acc.hadirReguler += r.hadirReguler;
      acc.hadirSorogan += r.hadirSorogan;
      acc.sebagaiBadal += r.sebagaiBadal;
      acc.totalMengajar += r.totalMengajar;
      acc.digantikan += r.digantikan;
      acc.izin += r.izin;
      acc.kosong += r.kosong;
      return acc;
    }, { hadirPagi: 0, hadirReguler: 0, hadirSorogan: 0, sebagaiBadal: 0, totalMengajar: 0, digantikan: 0, izin: 0, kosong: 0 });

    return { rows, totals };
  }

  const SESSION_TIME_WINDOWS = {
    pagi:  { start: '04:45', end: '07:00', label: '04:45 - 07:00 WIB' },
    subuh: { start: '04:45', end: '07:00', label: '04:45 - 07:00 WIB' },
    sore:  { start: '15:00', end: '18:00', label: '15:00 - 18:00 WIB' },
    jam1:  { start: '18:30', end: '19:55', label: '18:30 - 19:55 WIB' },
    pel1:  { start: '18:30', end: '19:55', label: '18:30 - 19:55 WIB' },
    jam2:  { start: '19:35', end: '21:15', label: '19:35 - 21:15 WIB' },
    pel2:  { start: '19:35', end: '21:15', label: '19:35 - 21:15 WIB' },
    jam3:  { start: '21:00', end: '22:45', label: '21:00 - 22:45 WIB' },
    pel3:  { start: '21:00', end: '22:45', label: '21:00 - 22:45 WIB' },
    malam: { start: '18:30', end: '23:00', label: '18:30 - 23:00 WIB' },
  };

  function evaluateSessionTimeLock({ sessionKey, targetDateISO, wibTime, isPiketMode = false } = {}) {
    const win = SESSION_TIME_WINDOWS[sessionKey] || { start: '00:00', end: '23:59', label: '-' };
    if (isPiketMode) {
      return {
        allowed: true,
        reason: 'piket_bypass',
        badgeText: '🔓 Mode Piket',
        message: '',
        windowLabel: win.label,
      };
    }

    if (!wibTime || !wibTime.dateISO || targetDateISO !== wibTime.dateISO) {
      return {
        allowed: false,
        reason: 'wrong_date',
        badgeText: '🔒 Di Luar Hari Ini',
        message: 'Pengisian hanya dibuka pada tanggal hari berjalan. Buka Mode Piket untuk susulan.',
        windowLabel: win.label,
      };
    }

    if (sessionKey === 'pagi' || sessionKey === 'subuh') {
      const dayKey = getDayKeyFromISO(targetDateISO);
      if (dayKey === 'JUMAT' || dayKey === 'MINGGU') {
        return {
          allowed: false,
          reason: 'routine_holiday',
          badgeText: '🔒 Libur Rutin Subuh',
          message: 'Sesi Pagi libur rutin Jumat & Ahad. Buka Mode Piket jika ada kegiatan khusus.',
          windowLabel: win.label,
        };
      }
    }

    const timeStr = String(wibTime.timeStr || '').slice(0, 5);
    if (timeStr >= win.start && timeStr <= win.end) {
      return {
        allowed: true,
        reason: 'within_window',
        badgeText: '🟢 Jam Sesi Aktif',
        message: '',
        windowLabel: win.label,
      };
    }

    if (timeStr < win.start) {
      return {
        allowed: false,
        reason: 'before_window',
        badgeText: `🔒 Buka ${win.start} WIB`,
        message: `Sesi ini baru dibuka pukul ${win.label}. Buka Mode Piket untuk input lebih awal.`,
        windowLabel: win.label,
      };
    }

    return {
      allowed: false,
      reason: 'after_window',
      badgeText: `🔒 Tutup (${win.end} WIB)`,
      message: `Jam sesi (${win.label}) sudah berakhir. Buka Mode Piket untuk input susulan.`,
      windowLabel: win.label,
    };
  }

  const exported = {
    DAY_KEYS,
    DAY_LABELS,
    ASATIDZ_SESSIONS,
    SESSION_TIME_WINDOWS,
    CLASS_PRIORITY,
    SKIP_MASTER_TEACHERS,
    DEFAULT_SCHEDULE,
    getDayKeyFromISO,
    evaluateSessionTimeLock,
    getMergedSchedule,
    getMergedMasterTeachers,
    getScheduleForDate,
    expandSlotEntries,
    mapAsatidzSessionToSantriCheck,
    computeMonthlyRecap,
  };

  if (typeof window !== 'undefined') {
    window.PPNUAsatidzSchedule = exported;
  }
  if (typeof globalObj !== 'undefined') {
    globalObj.PPNUAsatidzSchedule = exported;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
