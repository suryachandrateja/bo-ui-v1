import { createRouter, createWebHashHistory } from 'vue-router'

/**
 * Every destination is addressable.
 *
 * Object Kinds are deliberately absent from this table. They are
 * deployment-local data, so they appear as facets inside Catalog and as a
 * grouping inside Model -- never as routes. The previous interface compiled
 * Offers, Products and Programs into its shell, which is the same category of
 * error the backend made with a hardcoded Select field.
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'work', component: () => import('../views/WorkView.vue') },
    { path: '/catalog', name: 'catalog', component: () => import('../views/CatalogView.vue') },
    {
      path: '/catalog/:node',
      name: 'object',
      component: () => import('../views/ObjectView.vue'),
      props: true,
      children: [
        {
          path: '',
          name: 'object.index',
          redirect: (to) => ({ name: 'object.contract', params: to.params }),
        },
        {
          path: 'contract',
          name: 'object.contract',
          component: () => import('../views/object/ContractTab.vue'),
          props: true,
        },
        {
          path: 'content',
          name: 'object.content',
          component: () => import('../views/object/ContentTab.vue'),
          props: true,
        },
        {
          path: 'relationships',
          name: 'object.relationships',
          component: () => import('../views/object/RelationshipsTab.vue'),
          props: true,
        },
        {
          path: 'history',
          name: 'object.history',
          component: () => import('../views/object/HistoryTab.vue'),
          props: true,
        },
      ],
    },
    { path: '/model', name: 'model', component: () => import('../views/ModelView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
