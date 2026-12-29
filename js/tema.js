/* Roda antes de a página aparecer, para ela já abrir no tema escolhido. É um
   arquivo separado porque a segurança do site (vercel.json) não aceita script
   escrito dentro do HTML. */
document.documentElement.dataset.tema = Banco.lerPreferencia('tema', 'escuro');
