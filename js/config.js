/* Configuración del negocio. Es lo único que necesitas tocar para vender. */
window.CONFIG = {
  contactEmail: 'conexionapp00@gmail.com', // CAMBIA ESTO antes de publicar
  shareUrl: '',                           // dirección impresa en las imágenes; vacío = la del sitio

  // ¡Los códigos de prueba son visibles para cualquiera! Pon false antes de vender.
  allowTestCodes: true,

  plans: {
    free: {
      rank: 0, price: '$0', buyUrl: '',
      maxQuestions: 5, customCategories: false, nightCards: 5
    },
    plus: {
      rank: 1, price: '$1.99',
      buyUrl: '',                          // enlace de Gumroad / Ko-fi (https://...)
      maxQuestions: 20, customCategories: false, nightCards: 15,
      testCodes: ['PLUS-PRUEBA'],
      codeHashes: []                       // códigos reales: ver README
    },
    total: {
      rank: 2, price: '$4.99',
      buyUrl: '',
      maxQuestions: Infinity, customCategories: true, nightCards: 15,
      testCodes: ['TOTAL-PRUEBA'],
      codeHashes: [],
      popular: true
    }
  }
};
