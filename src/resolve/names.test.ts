import { describe, expect, it } from 'vitest'
import { sameHuman } from './names'

describe('sameHuman', () => {
  // Each of these returned true, so the departed leader was kept.
  it.each([
    ['Kim Tok-hun', 'Pak Thae-song'],
    ['Fiamē Naomi Mataʻafa', 'Laʻauli Leuatea Schmidt'],
    ['Rui Duarte de Barros', 'Ilídio Vieira Té'],
  ])('separates %s from %s', (left, right) => {
    expect(sameHuman(left, right)).toBe(false)
    expect(sameHuman(right, left)).toBe(false)
  })

  // One shared name is a family, a dynasty or a coincidence, not an identity.
  it.each([
    ['Idriss Déby', 'Mahamat Déby'],
    ['Hun Sen', 'Hun Manet'],
    ['Kim Jong Il', 'Kim Jong Un'],
    ['Abdel Fattah al-Burhan', 'Abdel Fattah el-Sisi'],
    ['Nawaf Al-Ahmad Al-Jaber Al-Sabah', 'Mishal Al-Ahmad Al-Jaber Al-Sabah'],
    ['Hamad bin Khalifa Al Thani', 'Tamim bin Hamad Al Thani'],
    ['Charles II', 'Charles III'],
    ['Raúl Castro', 'Fidel Castro'],
    // A mononym is a given name or a surname, never the patronymic between.
    ['Hamad II of Bahrain', 'Salman bin Hamad Al Khalifa'],
    // Head of state and head of government of one country, both in office.
    ['Frederik X', 'Mette Frederiksen'],
    ['Ibrahim Iskandar', 'Anwar Ibrahim'],
  ])('separates relatives and namesakes: %s / %s', (left, right) => {
    expect(sameHuman(left, right)).toBe(false)
  })

  it.each([
    ['Qasym-Zhomart Toqaev', 'Kassym-Jomart Tokayev'],
    ['Toqaev', 'Tokayev'],
    ['Mahamat Déby', 'Mahamat Deby'],
    ['Mahamat Idriss Déby Itno', 'Mahamat Déby'],
    ['Alexander Lukashenka', 'Alexander Lukashenko'],
    ['Ram Chandra Poudel', 'Ram Chandra Paudel'],
    ['Anura Kurankan Dissanayake', 'Anura Kumara Dissanayake'],
    ['Balen Shah', 'Balendra Shah'],
    ['Xi Jinping', 'Xi Jinping'],
    ['Tô Lâm', 'To Lam'],
    ['Kim Jong-un', 'Kim Jong Un'],
    ['Abdelfattah al-Burhan', 'Abdel Fattah al-Burhan'],
    ['Jonas Gahr Støre', 'Jonas Gahr Store'],
    ['Charles III of the United Kingdom', 'King Charles III'],
    ['Salman', 'Salman bin Abdulaziz Al Saud'],
    ['Uchral Nyam-Osor', 'Nyam-Osoryn Uchral'],
    ['Pope Leo XIV', 'Leo XIV'],
    ['Hamad II of Bahrain', 'Hamad bin Isa Al Khalifa'],
    ['Salman bin Hamad, Crown Prince of Bahrain', 'Salman bin Hamad Al Khalifa'],
    ['Philippe of Belgium', 'Philippe'],
    ['Abd al-Hamid Al-Dabiba', 'Abdul Hamid Dbeibeh'],
  ])('keeps spelling variants together: %s / %s', (left, right) => {
    expect(sameHuman(left, right)).toBe(true)
    expect(sameHuman(right, left)).toBe(true)
  })

  it('does not match a name with nothing left to compare', () => {
    expect(sameHuman('', 'Kim Jong Un')).toBe(false)
    expect(sameHuman('de la', 'de la')).toBe(false)
  })
})

describe('sameHuman: patronymics', () => {
  // "bin Salman" says whose son he is. Saudi Arabia links its king as "Salman",
  // and the crown prince was published with the king's Q-id.
  it.each([
    ['Salman', 'Mohammed bin Salman'],
    ['Hamad', 'Salman ibn Hamad'],
  ])('%s is not %s', (a, b) => {
    expect(sameHuman(a, b)).toBe(false)
    expect(sameHuman(b, a)).toBe(false)
  })
  it('still reads a given name alone as the person', () => {
    expect(sameHuman('Salman', 'Salman bin Abdulaziz Al Saud')).toBe(true)
  })
})

describe('sameHuman: brothers', () => {
  it('needs the given names to agree, not the father\'s', () => {
    // Oman's deputy prime minister was read as its sultan.
    expect(sameHuman('Haitham bin Tarik Al Said', "Asa'ad bin Tariq")).toBe(false)
    expect(sameHuman('Haitham bin Tarik Al Said', 'Haitham bin Tariq')).toBe(true)
    expect(sameHuman('Mohamed bin Zayed Al Nahyan', 'Mohammed bin Zayed')).toBe(true)
  })
})
