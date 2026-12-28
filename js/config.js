/* Configuración del negocio. Es lo único que necesitas tocar para vender. */
window.CONFIG = {
  contactEmail: 'conexionapp00@gmail.com', // CAMBIA ESTO antes de publicar
  shareUrl: '',                           // dirección impresa en las imágenes; vacío = la del sitio

  // ¡Los códigos de prueba son visibles para cualquiera! Pon false antes de vender.
  allowTestCodes: false,

  plans: {
    free: {
      rank: 0, price: '$0', buyUrl: '',
      maxQuestions: 5, customCategories: false, nightCards: 5
    },
    plus: {
      rank: 1, price: '$2.99',
      buyUrl: 'https://ko-fi.com/s/7dafcec107',                          // enlace de Gumroad / Ko-fi (https://...)
      maxQuestions: 20, customCategories: false, nightCards: 15,
      testCodes: ['PLUS-PRUEBA'],
      codeHashes: ['f2ecf1930cb82f48ab0357a0e82d7ae35d993049db7ba14e24911963c8170337']                       // códigos reales: ver README
    },
    total: {
      rank: 2, price: '$5.99',
      buyUrl: 'https://ko-fi.com/s/1da659f1ab',
      maxQuestions: Infinity, customCategories: true, nightCards: 15,
      testCodes: ['TOTAL-PRUEBA'],
      codeHashes: ['99976e1ccbe4aa1fedd0329c86e00acc3c27e6a22e47019b003b52353a13a7d0'],
      popular: true
    }
  }
};
