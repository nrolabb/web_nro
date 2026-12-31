const { requireResNroEnabled } = require('../../middleware/res-nro.middleware');
const resNroHelper = require('../../helper/res-nro');

module.exports = {
  name: 'res-nro',
  method: 'GET',
  middleware: [requireResNroEnabled],
  run: async ({ res, sql, user, options }) => {
    res.set('Cache-Control', 'no-store');
    const userInfo = await user.getInfo();
    const account = Array.isArray(userInfo) ? userInfo[0] : null;
    const shopData = await resNroHelper.getShopData(sql, account?.id || null);

    return res.render('res_nro/index.ejs', {
      user: Array.isArray(userInfo) ? userInfo : [],
      account,
      options,
      activeTab: 'shop',
      categories: resNroHelper.CATEGORIES,
      items: shopData.items,
      cartCount: shopData.cartCount,
      purchasedCount: shopData.purchasedCount
    });
  }
};
