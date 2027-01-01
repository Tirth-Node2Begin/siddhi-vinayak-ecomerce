let last = "";

export const rememberEnquiryList = (search: string) => {
  last = search;
};

/** The enquiry list as it was left, so "Enquiries" on an enquiry leads back to the same filters and page. */
export const lastEnquiryList = () => `/crm/enquiries/${last && `?${last}`}`;
