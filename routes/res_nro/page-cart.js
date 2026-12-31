const { isLogin } = require('../../middleware/auth.middleware');
const { requireResNroEnabled } = require('../../middleware/res-nro.middleware');
const resNroHelper = require('../../helper/res-nro');

module.exports = {
  name: 'res-nro/cart',
  method: 'GET',
  middleware: [requireResNroEnabled, isLogin],
  run: async ({ res, sql, user, options }) => {
    res.set('Cache-Control', 'no-store');
    const userInfo = await user.getInfo();
    const account = Array.isArray(userInfo) ? userInfo[0] : null;
    const data = await resNroHelper.getCartAndPurchased(sql, account.id);

    return res.render('res_nro/cart.ejs', {
      user: Array.isArray(userInfo) ? userInfo : [],
      account,
      options,
      activeTab: 'cart',
      cartItems: data.cartItems,
      totalPrice: data.totalPrice,
      purchasedItems: data.purchasedItems,
      cartCount: data.cartItems.length,
      purchasedCount: data.purchasedItems.length
    });
  }
};
