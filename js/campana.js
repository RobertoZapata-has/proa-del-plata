// Proa del Plata · la campaña de 1814 (Brown contra la escuadra de Montevideo)
// Cada capítulo es una batalla contra la compu con su regla especial.
// estrellas: según 'turnos' (menos es mejor) o 'barcos' (barcos propios perdidos)

export const CAPITULOS = [
  {
    id: 'martin-garcia', n: 1, titulo: 'Martín García', fecha: '10 al 15 de marzo de 1814',
    mapa: 'martin-garcia', nivel: 'grumete', rival: 'Romarate', empieza: 'h',
    regla: 'La Hércules encalló: tu fragata arranca con un impacto en el casco.',
    objetivo: 'Hundí la escuadra de Romarate.',
    danio: { fragata: [1] },
    estrellas: { tipo: 'turnos', dos: 50, tres: 38 },
    intro: [
      { q: 'p', cara: 'neutro', t: 'Marzo de 1814. Montevideo sigue en manos del Rey y sus barcos son los dueños del río.' },
      { q: 'p', cara: 'catalejo', t: 'El comandante Brown armó una escuadra nueva y vamos por la isla Martín García, la llave de los ríos.' },
      { q: 'r', cara: 'burla', t: '¿Esos cascarones son vuestra escuadra? ¡Romarate os espera, chavales!' },
      { q: 'p', cara: 'alarma', t: '¡Mi capitán! ¡La Hércules tocó fondo en el bajío! Peleamos igual: ¡a los cañones!' },
    ],
    gana: [
      { q: 'p', cara: 'victoria', t: '¡La isla es nuestra! Romarate se fue río arriba, por el Uruguay.' },
    ],
    pierde: [
      { q: 'r', cara: 'victoria', t: '¡Ja! Volved a Buenos Aires a remendar las velas.' },
      { q: 'p', cara: 'averiado', t: 'Así no, mi capitán. Brown no se rinde: ¡otra vez!' },
    ],
    historia: 'La Hércules, la nave de Brown, quedó varada frente a la isla y aguantó el cañoneo varios días. El 15 de marzo los patriotas desembarcaron y tomaron Martín García, y Romarate se retiró por el río Uruguay.',
  },
  {
    id: 'arroyo-china', n: 2, titulo: 'Arroyo de la China', fecha: '28 de marzo de 1814',
    mapa: 'delta', nivel: 'marinero', rival: 'Romarate', empieza: 'g',
    regla: 'Vas con la flotilla chica: solo la goleta, la cañonera y el falucho.',
    objetivo: 'Resistí 16 turnos de Romarate sin que te hunda todo.',
    roles: ['goleta', 'canonera', 'falucho'],
    resistir: 16,
    estrellas: { tipo: 'barcos', dos: 1, tres: 0 },
    intro: [
      { q: 'p', cara: 'neutro', t: 'Brown mandó a Tomás Notter a perseguir a Romarate por el río Uruguay, con tres barquitos nomás.' },
      { q: 'r', cara: 'catalejo', t: 'Aquí, en el Arroyo de la China, os estábamos esperando. Ahora sois vosotros la presa.' },
      { q: 'p', cara: 'alarma', t: '¡Son muchos más que nosotros! Hay que aguantar hasta que se canse.' },
    ],
    gana: [
      { q: 'p', cara: 'festejo', t: '¡Aguantamos! Romarate se quedó sin pólvora y nosotros seguimos a flote.' },
    ],
    pierde: [
      { q: 'r', cara: 'victoria', t: '¡Ni uno queda! ¡El Uruguay es del Rey!' },
      { q: 'p', cara: 'hundido', t: 'Fue lo mismo que le pasó a Notter… Pero la historia se puede escribir distinto: ¡de nuevo!' },
    ],
    historia: 'En la historia real fue una derrota: la flotilla de Notter fue vencida por Romarate y Notter murió en el combate. Fue el único golpe fuerte que sufrió Brown en toda la campaña.',
  },
  {
    id: 'bloqueo', n: 3, titulo: 'El bloqueo', fecha: 'Abril de 1814',
    mapa: 'banco-ortiz', nivel: 'marinero', rival: 'Romarate', empieza: 'h', noche: true,
    regla: 'Combate nocturno, y los víveres alcanzan para 55 turnos.',
    objetivo: 'Hundí la escuadra antes de que se terminen los víveres.',
    limite: 55,
    estrellas: { tipo: 'turnos', dos: 46, tres: 38 },
    intro: [
      { q: 'p', cara: 'catalejo', t: 'Abril. Brown cerró el puerto de Montevideo: ni un barco entra ni sale.' },
      { q: 'r', cara: 'neutro', t: 'De noche, chaval, de noche nadie ve nada. Ya pasaremos los víveres.' },
      { q: 'p', cara: 'burla', t: '¡Tenemos bengalas, maturrango! Pero apurate, mi capitán: la galleta se acaba.' },
    ],
    gana: [
      { q: 'p', cara: 'victoria', t: '¡Ni una lancha pasó! Montevideo está cada vez más sola.' },
    ],
    pierde: [
      { q: 'r', cara: 'burla', t: '¡Ya no tenéis ni para el mate! Volved a casa, insurgentes.' },
      { q: 'p', cara: 'averiado', t: 'Nos ganó el hambre… Reintentemos, y esta vez sin perder tiros.' },
    ],
    historia: 'Desde fines de abril la escuadra de Brown bloqueó Montevideo por agua, mientras el ejército la sitiaba por tierra. La ciudad se quedaba sin víveres y sin ayuda de España.',
  },
  {
    id: 'buceo', n: 4, titulo: 'El Buceo', fecha: '14 al 17 de mayo de 1814',
    mapa: 'banco-ingles', nivel: 'capitan', rival: 'Sierra', empieza: 'g',
    regla: 'La batalla grande: Sierra sale con toda su escuadra y dispara primero.',
    objetivo: 'Hundí la escuadra de Sierra frente a Montevideo.',
    estrellas: { tipo: 'turnos', dos: 46, tres: 38 },
    intro: [
      { q: 'p', cara: 'neutro', t: 'Mayo. Brown hizo como que se retiraba, para sacar a los realistas lejos de los cañones del puerto.' },
      { q: 'r', cara: 'festejo', t: '¡Huyen! ¡El capitán Miguel de la Sierra los va a barrer del río!' },
      { q: 'p', cara: 'burla', t: '¿Huir? Eso era una trampa, maturrango. ¡Ahora sí: todos a sus puestos!' },
    ],
    gana: [
      { q: 'p', cara: 'victoria', t: '¡VICTORIA! ¡El Río de la Plata es libre!' },
      { q: 'r', cara: 'hundido', t: 'Se acabó… Montevideo no aguantará mucho más.' },
    ],
    pierde: [
      { q: 'r', cara: 'victoria', t: '¡Viva el Rey! ¡Sierra es el amo del Plata!' },
      { q: 'p', cara: 'averiado', t: 'Una sola batalla más, mi capitán. Esta la ganamos.' },
    ],
    historia: 'Entre el 14 y el 17 de mayo Brown venció a la escuadra de Miguel de la Sierra frente al Buceo. Una bala le destrozó una pierna, pero siguió al mando. Sin barcos, Montevideo se rindió el 23 de junio de 1814.',
  },
];

export const EPILOGO = [
  { q: 'p', cara: 'victoria', t: '23 de junio de 1814: Montevideo se rinde. Se terminó el poder del Rey en el Río de la Plata.' },
  { q: 'p', cara: 'festejo', t: 'San Martín dijo que fue lo más importante que había hecho la revolución hasta entonces. ¡Y vos estuviste ahí, mi capitán!' },
];

export const capitulo = id => CAPITULOS.find(c => c.id === id);

// cuántas estrellas da una victoria
export function estrellasDe(cap, est) {
  if (!est || est.fin !== 'h') return 0;
  const e = cap.estrellas;
  const v = e.tipo === 'turnos' ? est.jugadas.h : est.mia.barcos.filter(b => b.hundido).length;
  return v <= e.tres ? 3 : v <= e.dos ? 2 : 1;
}
export function textoEstrellas(cap) {
  const e = cap.estrellas;
  return e.tipo === 'turnos'
    ? [`Ganá`, `Ganá en ${e.dos} turnos o menos`, `Ganá en ${e.tres} turnos o menos`]
    : [`Resistí`, `Resistí perdiendo ${e.dos} barco como mucho`, `Resistí sin perder ningún barco`];
}
