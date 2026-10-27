import { createRouter, createWebHashHistory } from 'vue-router'

/**
 * Every destination is addressable.
 *
 * Business categories are deployment-local data, so they remain filters in
 * the Library instead of being compiled into the shell as routes.
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: { name: 'library' },
    },
    {
      path: '/library',
      name: 'library',
      component: () => import('../views/LibraryView.vue'),
    },
    {
      path: '/library/business-objects',
      name: 'library.objects',
      component: () => import('../views/CatalogView.vue'),
    },
    {
      path: '/library/connections',
      name: 'library.connections',
      component: () => import('../views/library/ConnectionsView.vue'),
    },
    {
      path: '/library/change-sets',
      name: 'library.change-sets',
      component: () => import('../views/library/ChangeSetsView.vue'),
    },
    {
      path: '/library/change-sets/:changeSetId',
      name: 'library.change-sets.detail',
      component: () => import('../views/library/ChangeSetDetailView.vue'),
      props: true,
    },
    {
      path: '/library/identity',
      name: 'library.identities',
      component: () => import('../views/library/IdentityDirectoryView.vue'),
    },
    {
      path: '/library/identity/new',
      name: 'library.identities.new',
      component: () => import('../views/library/IdentityCreateView.vue'),
    },
    {
      path: '/library/identity/:identityId',
      name: 'library.identities.detail',
      component: () => import('../views/library/IdentityDetailView.vue'),
      props: true,
    },
    { path: '/library/users', redirect: { name: 'library.identities' } },
    { path: '/catalog', redirect: { name: 'library.objects' } },
    {
      path: '/objects/:node',
      alias: ['/library/:node', '/library/business-objects/:node'],
      name: 'object',
      component: () => import('../views/ObjectView.vue'),
      props: true,
      children: [
        {
          path: '',
          name: 'object.index',
          redirect: (to) => ({ name: 'object.content', params: to.params }),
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
    {
      path: '/templates',
      name: 'templates',
      component: () => import('../views/TemplatesHomeView.vue'),
    },
    {
      path: '/templates/business-objects',
      name: 'templates.objects',
      component: () => import('../views/settings/TemplatesSettingsView.vue'),
    },
    {
      path: '/templates/collections',
      name: 'templates.collections',
      component: () => import('../views/settings/CollectionsSettingsView.vue'),
    },
    {
      path: '/templates/collections/new',
      name: 'templates.collections.new',
      component: () => import('../views/settings/CollectionCreateView.vue'),
    },
    {
      path: '/templates/business-objects/new',
      name: 'templates.objects.new',
      component: () => import('../views/settings/ObjectTemplateCreateView.vue'),
    },
    {
      path: '/templates/connections',
      name: 'templates.connections',
      component: () => import('../views/settings/ConnectionsSettingsView.vue'),
    },
    {
      path: '/templates/connections/new',
      name: 'templates.connections.new',
      component: () => import('../views/settings/ConnectionTemplateCreateView.vue'),
    },
    { path: '/settings', redirect: { name: 'templates' } },
    { path: '/settings/collections', redirect: { name: 'templates.collections' } },
    { path: '/settings/templates', redirect: { name: 'templates.objects' } },
    { path: '/settings/connections', redirect: { name: 'templates.connections' } },
    { path: '/model', redirect: { name: 'templates' } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'library' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
