/**
 * The store screenshots' songs: made up for them, words and titles, so the
 * listings show no real song (the app ships none). Each is imported from
 * an OpenSong file, as a church imports its own songs. The first is the
 * one on the screen; its chorus, the second slide, is live. No title has
 * a comma: the import drops it.
 */
export type StoreLanguage = 'ro' | 'en'

export interface StoreSong {
  title: string
  key: string
  /** OpenSong's sections: `V1`, `C`, `V2`, each its lines. */
  sections: [label: string, lines: string[]][]
}

export const STORE_SONGS: Record<StoreLanguage, StoreSong[]> = {
  ro: [
    {
      title: 'Dimineață de duminică',
      key: 'Re major',
      sections: [
        [
          'V1',
          [
            'Ne-adunăm din nou în casa Ta,',
            'Cu dor de Tine am venit,',
            'Lăsăm la ușă grija toată,',
            'Căci Tu ne-ai chemat și ne-ai primit.',
          ],
        ],
        [
          'C',
          [
            'Slavă Ție, Doamne, dimineața,',
            'Slavă Ție pentru ziua nouă,',
            'Tu ne dai putere, Tu ne dai viața,',
            'Harul Tău coboară ca o rouă.',
          ],
        ],
        [
          'V2',
          [
            'Deschidem Cartea și ascultăm',
            'Cuvântul Tău cel viu și sfânt,',
            'Cu frații noștri ne rugăm',
            'Să fie voia Ta pe pământ.',
          ],
        ],
      ],
    },
    {
      title: 'Pe drumul Tău',
      key: 'Sol major',
      sections: [
        [
          'V1',
          [
            'Pe drumul Tău vreau să merg, Isuse,',
            'Chiar dacă e îngust și greu,',
            'Tu ești lumina pașilor mei',
            'Și mă ții de mână mereu.',
          ],
        ],
        [
          'C',
          [
            'Te urmez, Te urmez,',
            'Oriunde mă vei duce, Te urmez,',
            'Prin vale sau pe munte,',
            'Cu Tine pas cu pas eu merg.',
          ],
        ],
        [
          'V2',
          [
            'Când vine noaptea și mi-e frică,',
            'Aud cum glasul Tău mă cheamă,',
            'Mă ridici când cad, mă porți,',
            'Și-n brațul Tău nu-mi este teamă.',
          ],
        ],
      ],
    },
    {
      title: 'Har peste har',
      key: 'Do major',
      sections: [
        [
          'V1',
          [
            'Din plinătatea Ta primim',
            'Har peste har, zi după zi,',
            'Nu-l merităm, dar Tu ni-l dai,',
            'Și-n dragostea Ta vom trăi.',
          ],
        ],
        [
          'C',
          [
            'Har peste har, iubire fără margini,',
            'Har peste har, din cer coboară,',
            'Ce n-am putut plăti vreodată',
            'Tu ai plătit pe cruce-odată.',
          ],
        ],
        [
          'V2',
          [
            'Când inima mi-e rece și goală,',
            'Tu vii și o umpli din nou,',
            'Și cânt, căci tot ce am e de la Tine,',
            'Isuse, Păstorul meu cel bun.',
          ],
        ],
      ],
    },
    {
      title: 'Inima mea Îi cântă',
      key: 'La minor',
      sections: [
        [
          'V1',
          [
            'Cântă, inima mea, cântă Domnului,',
            'Spune ce-a făcut pentru tine,',
            'Din groapă te-a scos, te-a îmbrăcat',
            'Și-n fiecare zi e cu tine.',
          ],
        ],
        [
          'C',
          [
            'Aleluia, Lui să-I cântăm,',
            'Aleluia, numele-I lăudăm,',
            'El e credincios în veci,',
            'Aleluia, Lui să-I cântăm.',
          ],
        ],
        [
          'V2',
          [
            'Când nu mai ai cuvinte de spus,',
            'Când lacrimi îți umplu privirea,',
            'Cântă încet, El te aude',
            'Și-ți dă înapoi bucuria.',
          ],
        ],
      ],
    },
    {
      title: 'Lângă Tine e pace',
      key: 'Fa major',
      sections: [
        [
          'V1',
          [
            'În zgomotul acestei lumi',
            'Eu caut un loc liniștit',
            'Și-l aflu doar la pieptul Tău,',
            'Isuse, Tu m-ai odihnit.',
          ],
        ],
        [
          'C',
          [
            'Lângă Tine e pace,',
            'Lângă Tine e bine,',
            'Orice furtună tace',
            'Când sunt lângă Tine.',
          ],
        ],
        [
          'V2',
          [
            'Când gândurile mă frământă',
            'Și noaptea pare fără sfârșit,',
            'Tu-mi spui încet: nu te teme,',
            'Și-n mâna Ta sunt liniștit.',
          ],
        ],
      ],
    },
    {
      title: 'Tu ne-ai adunat',
      key: 'Mi major',
      sections: [
        [
          'V1',
          [
            'Din case și din drumuri multe',
            'Tu ne-ai adunat aici,',
            'Bătrâni și tineri, mari și mici,',
            'Suntem ai Tăi, Isuse, toți.',
          ],
        ],
        [
          'C',
          [
            'O familie, un singur Domn,',
            'O credință, un botez,',
            'Mână-n mână, gând la gând,',
            'Pentru Tine noi trăim.',
          ],
        ],
        [
          'V2',
          [
            'Când unul plânge, plângem toți,',
            'Când unul râde, ne bucurăm,',
            'Purtăm poveri unii altora',
            'Și astfel legea Ta-mplinim.',
          ],
        ],
      ],
    },
    {
      title: 'Mulțumim pentru pâine',
      key: 'Re major',
      sections: [
        [
          'V1',
          [
            'Mulțumim pentru pâinea de azi,',
            'Pentru masa la care ne-adunăm,',
            'Pentru casă, pentru cei dragi,',
            'Doamne, Ție Îți mulțumim.',
          ],
        ],
        [
          'C',
          [
            'Toate vin de la Tine,',
            'Orice dar e de sus,',
            'Pentru tot ce e bine,',
            'Îți mulțumim, Isuse.',
          ],
        ],
        [
          'V2',
          [
            'Pentru zilele cu soare',
            'Și pentru cele cu ploi,',
            'Ai fost credincios în toate',
            'Și ai grijă mereu de noi.',
          ],
        ],
      ],
    },
    {
      title: 'Rămâi cu noi',
      key: 'Sol major',
      sections: [
        [
          'V1',
          [
            'Seara se lasă lin și blând,',
            'Se stinge ziua încet, încet,',
            'Îți mulțumim că ne-ai păzit',
            'Și ne-ai purtat pe drumul drept.',
          ],
        ],
        [
          'C',
          [
            'Rămâi cu noi, e seară,',
            'Rămâi, Isuse, aici,',
            'Tu ești lumina noastră',
            'Când noaptea vine peste noi.',
          ],
        ],
        [
          'V2',
          [
            'Lăsăm în mâna Ta, Isuse,',
            'Pe cei iubiți, pe cei bolnavi,',
            'Și dimineața, când ne trezim,',
            'Din nou Îți vom mulțumi.',
          ],
        ],
      ],
    },
  ],
  en: [
    {
      title: 'Sunday Morning',
      key: 'D major',
      sections: [
        [
          'V1',
          [
            'We gather in Your house again,',
            'With longing hearts we come to You,',
            'We leave our worries at the door,',
            'For You have called and made us new.',
          ],
        ],
        [
          'C',
          [
            'Glory to You, Lord, this morning,',
            'Glory for the day You give,',
            'You are our strength and our life,',
            'In Your grace we rise and live.',
          ],
        ],
        [
          'V2',
          [
            'We open up Your Word and hear',
            'Your voice that guides us on our way,',
            'Together, side by side, we pray:',
            'Your kingdom come on earth today.',
          ],
        ],
      ],
    },
    {
      title: 'Along Your Way',
      key: 'G major',
      sections: [
        [
          'V1',
          [
            'I want to walk along Your way,',
            'Though it is narrow, steep and long,',
            'You are the light before my feet,',
            'You hold my hand and make me strong.',
          ],
        ],
        [
          'C',
          [
            'I will follow, I will follow,',
            'Anywhere You lead, I’ll go,',
            'Through the valley, on the mountain,',
            'Step by step with You I go.',
          ],
        ],
        [
          'V2',
          [
            'And when the night comes and I fear,',
            'I hear Your voice that calls my name,',
            'You lift me up each time I fall,',
            'Your arms around me stay the same.',
          ],
        ],
      ],
    },
    {
      title: 'Grace upon Grace',
      key: 'C major',
      sections: [
        [
          'V1',
          [
            'From Your abundance we receive',
            'Grace upon grace, day after day,',
            'We don’t deserve it, still You give,',
            'And in Your love we’ll always stay.',
          ],
        ],
        [
          'C',
          [
            'Grace upon grace, a love that has no ending,',
            'Grace upon grace, from heaven pouring down,',
            'The debt that we could never pay',
            'You paid it on the cross that day.',
          ],
        ],
        [
          'V2',
          [
            'When my heart is cold and empty,',
            'You come and fill it up again,',
            'And I will sing, for all I have',
            'Comes from You, my Shepherd and my Friend.',
          ],
        ],
      ],
    },
    {
      title: 'My Soul Will Sing',
      key: 'A minor',
      sections: [
        [
          'V1',
          [
            'Sing, my soul, sing to the Lord,',
            'Tell of all He’s done for you,',
            'He lifted you out of the pit,',
            'And every day His love is new.',
          ],
        ],
        [
          'C',
          [
            'Hallelujah, sing to Him,',
            'Hallelujah, praise His name,',
            'He is faithful evermore,',
            'Hallelujah, sing to Him.',
          ],
        ],
        [
          'V2',
          [
            'When you have no words to say,',
            'When tears are filling up your eyes,',
            'Sing softly, for He hears you',
            'And brings the joy back to your life.',
          ],
        ],
      ],
    },
    {
      title: 'Beside You There Is Peace',
      key: 'F major',
      sections: [
        [
          'V1',
          [
            'In all the noise around me',
            'I’m searching for a quiet place,',
            'I find it only close to You,',
            'Jesus, resting in Your grace.',
          ],
        ],
        [
          'C',
          [
            'Beside You there is peace,',
            'Beside You all is well,',
            'The wind and storm will cease',
            'And in Your arms I dwell.',
          ],
        ],
        [
          'V2',
          [
            'When worries keep me restless',
            'And night seems like it has no end,',
            'You whisper softly: do not fear,',
            'I’m safe within Your hand, my Friend.',
          ],
        ],
      ],
    },
    {
      title: 'You Brought Us Together',
      key: 'E major',
      sections: [
        [
          'V1',
          [
            'From many homes and many roads',
            'You brought us here to be as one,',
            'The old, the young, the great, the small,',
            'We all are Yours, through Christ the Son.',
          ],
        ],
        [
          'C',
          [
            'One family, one Lord,',
            'One faith and one hope we share,',
            'Hand in hand, with one accord,',
            'We praise You everywhere.',
          ],
        ],
        [
          'V2',
          [
            'When one is weeping, all of us weep,',
            'When one rejoices, we rejoice,',
            'We bear each other’s burdens here',
            'And sing Your praise with one voice.',
          ],
        ],
      ],
    },
    {
      title: 'Thank You for Our Bread',
      key: 'D major',
      sections: [
        [
          'V1',
          [
            'We thank You for our bread today,',
            'For the table where we meet,',
            'For our homes and those we love,',
            'Lord, Your goodness is complete.',
          ],
        ],
        [
          'C',
          [
            'Every gift comes from You,',
            'Every good thing from above,',
            'For all that’s good and true,',
            'Thank You, Jesus, for Your love.',
          ],
        ],
        [
          'V2',
          [
            'For the days of shining sun',
            'And for the days of wind and rain,',
            'You were faithful in them all,',
            'And You take care of us again.',
          ],
        ],
      ],
    },
    {
      title: 'Stay with Us',
      key: 'G major',
      sections: [
        [
          'V1',
          [
            'The evening falls so soft and still,',
            'The daylight slowly fades away,',
            'We thank You, Lord, You kept us safe',
            'And led us on the narrow way.',
          ],
        ],
        [
          'C',
          [
            'Stay with us, it’s evening,',
            'Stay with us, Jesus, here,',
            'You are our light, our morning,',
            'When night is drawing near.',
          ],
        ],
        [
          'V2',
          [
            'We place into Your caring hands',
            'The ones we love, the sick, the weak,',
            'And when the morning comes again,',
            'It’s thanks to You our hearts will speak.',
          ],
        ],
      ],
    },
  ],
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Each verse, then the chorus: sung as written, nothing for the app to add. */
function presentationOrder(sections: StoreSong['sections']): string {
  return sections
    .filter(([label]) => label !== 'C')
    .flatMap(([label]) => [label, 'C'])
    .join(' ')
}

/** The song as an OpenSong file: lyric lines start with a space. */
export function openSongXml({ title, key, sections }: StoreSong): string {
  const lyrics = sections
    .map(([label, lines]) =>
      [`[${label}]`, ...lines.map((line) => ` ${escapeXml(line)}`)].join('\n'),
    )
    .join('\n\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<song>
  <title>${escapeXml(title)}</title>
  <key_line>${escapeXml(key)}</key_line>
  <presentation>${presentationOrder(sections)}</presentation>
  <lyrics>${lyrics}</lyrics>
</song>
`
}
